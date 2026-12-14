import { describe, expect, it, vi, beforeEach } from 'vitest';
import { analyzeSource, ApiError } from '@/lib/api-client';
import { runAnalysis, toAnalysisRecord, validateSourceInput, AnalysisInputError } from '@/lib/analysis-engine';
import { MAX_SOURCE_BYTES, MAX_SOURCE_LINES } from '@/constants/analysis';
import type { ApiAnalyzeResponse } from '@/types';

const validResponse: ApiAnalyzeResponse = {
  analysisId: 'analysis-123',
  filename: 'vault.gno',
  analyzerVersion: '0.1.0',
  riskClassification: 'HIGH',
  summary: 'Summary from backend.',
  functions: [
    { name: 'Withdraw', sensitive: true, line: 12, description: 'Withdraws funds' },
  ],
  findings: [
    {
      id: 'RG-001-f1',
      title: 'Missing Caller Check',
      severity: 'High',
      source: 'static',
      file: 'vault.gno',
      line: 14,
      function: 'Withdraw',
      evidence: 'owner = newOwner',
      explanation: 'No caller check.',
      recommendation: 'Add caller check.',
      confidence: 'High',
    },
  ],
  metadata: {
    analyzedAt: '2026-12-13T10:00:00Z',
    staticRuleCount: 6,
    staticFindings: 1,
    aiFindings: 0,
    aiUsed: false,
    parserErrors: [],
  },
  disclaimer: 'RealmGuard disclaimer.',
};

describe('analysis API contract adapter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts a valid backend analysis response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => validResponse,
    }));

    const result = await analyzeSource('http://localhost:8080', {
      filename: 'vault.gno',
      sourceCode: 'package main',
    });

    expect(result.analysisId).toBe('analysis-123');
    expect(result.riskClassification).toBe('HIGH');
  });

  it('maps backend fields into the UI analysis record', async () => {
    const record = await toAnalysisRecord(validResponse, {
      filename: 'ignored.gno',
      sourceCode: 'package main',
      realmPath: 'gno.land/r/demo/vault',
    });

    expect(record.id).toBe('analysis-123');
    expect(record.riskLevel).toBe('HIGH');
    expect(record.createdAt).toBe('2026-12-13T10:00:00Z');
    expect(record.metadata.timestamp).toBe('2026-12-13T10:00:00Z');
    expect(record.metadata.analyzedAt).toBe('2026-12-13T10:00:00Z');
    expect(record.metadata.analyzerVersion).toBe('0.1.0');
    expect(record.metadata.aiUsed).toBe(false);
    expect(record.metadata.staticRuleCount).toBe(6);
    expect(record.metadata.staticFindings).toBe(1);
    expect(record.metadata.aiFindings).toBe(0);
    expect(record.metadata.parserErrors).toEqual([]);
    expect(record.filename).toBe('vault.gno');
    expect(record.realmPath).toBe('gno.land/r/demo/vault');
    expect(record.mode).toBe('api');
    expect(record.disclaimer).toBe('RealmGuard disclaimer.');
  });

  it('rejects missing required backend fields with a clear validation error', async () => {
    const bad = { ...validResponse } as Record<string, unknown>;
    delete bad.analysisId;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => bad,
    }));

    await expect(analyzeSource('http://localhost:8080', {
      filename: 'vault.gno',
      sourceCode: 'package main',
    })).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      message: expect.stringContaining('analysisId'),
    });
  });

  it('keeps live API failures distinguishable from successful live analysis', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));

    await expect(runAnalysis(
      { filename: 'vault.gno', sourceCode: 'package main' },
      { apiBaseUrl: 'http://localhost:8080', network: 'testnet', fallbackToDemo: false },
    )).rejects.toBeInstanceOf(ApiError);

    const fallback = await runAnalysis(
      { filename: 'vault.gno', sourceCode: 'package main' },
      { apiBaseUrl: 'http://localhost:8080', network: 'testnet', fallbackToDemo: true },
    );

    expect(fallback.source).toBe('demo');
    expect(fallback.analysis.mode).toBe('demo');
    expect(fallback.notice).toContain('local demo analysis instead');
    expect(fallback.notice).toContain('not a live backend result');
  });
});

describe('source validation (backend default limits)', () => {
  it('accepts source below byte and line limits', () => {
    expect(() => validateSourceInput('package main\n\nfunc main() {}\n')).not.toThrow();
  });

  it('rejects empty source', () => {
    expect(() => validateSourceInput('   \n\t  ')).toThrow(AnalysisInputError);
  });

  it('rejects source above the byte limit', () => {
    const tooBig = 'a'.repeat(MAX_SOURCE_BYTES + 1);
    expect(() => validateSourceInput(tooBig)).toThrowError(/bytes/);
  });

  it('rejects source above the line limit', () => {
    const tooManyLines = Array.from({ length: MAX_SOURCE_LINES + 1 }, () => 'p').join('\n');
    expect(() => validateSourceInput(tooManyLines)).toThrowError(/lines/);
  });

  it('measures multibyte UTF-8 content by bytes, not JS string length', () => {
    // '€' is 1 JS char (code unit length 1) but 3 UTF-8 bytes.
    const euro = '€';
    const count = Math.floor(MAX_SOURCE_BYTES / 3) + 1;
    const source = euro.repeat(count);
    expect(source.length).toBeLessThan(MAX_SOURCE_BYTES); // char length would look safe
    expect(new TextEncoder().encode(source).byteLength).toBeGreaterThan(MAX_SOURCE_BYTES);
    expect(() => validateSourceInput(source)).toThrowError(/bytes/);
  });

  it('surfaces backend 413 responses clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 413,
      json: async () => ({ error: 'sourceCode exceeds maximum allowed size of 102400 bytes', code: 413 }),
    }));

    await expect(runAnalysis(
      { filename: 'vault.gno', sourceCode: 'package main' },
      { apiBaseUrl: 'http://localhost:8080', network: 'testnet', fallbackToDemo: false },
    )).rejects.toMatchObject({
      name: 'AnalysisInputError',
      status: 413,
      message: expect.stringContaining('100 KB'),
    });
  });
});
