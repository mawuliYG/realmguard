import { describe, expect, it, vi, beforeEach } from 'vitest';
import { analyzeSource, ApiError } from '@/lib/api-client';
import { runAnalysis, toAnalysisRecord, validateSourceInput, AnalysisInputError } from '@/lib/analysis-engine';
import { MAX_SOURCE_BYTES, MAX_SOURCE_LINES } from '@/constants/analysis';
import type { ApiAnalyzeResponse } from '@/types';

// Matches actual backend AnalyzeResponse JSON (backend/internal/models/models.go).
const validResponse: ApiAnalyzeResponse = {
  id: 'analysis-123',
  summary: 'Summary from backend.',
  riskLevel: 'HIGH',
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
    analyzerVersion: '0.1.0',
    parserErrors: [],
    aiUsed: false,
    timestamp: '2026-12-13T10:00:00Z',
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

    expect(result.id).toBe('analysis-123');
    expect(result.riskLevel).toBe('HIGH');
    expect(result.metadata.timestamp).toBe('2026-12-13T10:00:00Z');
    expect(result.metadata.analyzerVersion).toBe('0.1.0');
  });

  it('captures the originating backend and exposed instance ID from Analyze', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(validResponse), {
      headers: { 'X-RealmGuard-Instance-ID': 'instance-one' },
    })));
    const result = await runAnalysis(
      { filename: 'vault.gno', sourceCode: 'package main' },
      { apiBaseUrl: 'http://localhost:8080/', network: 'testnet', fallbackToDemo: false },
    );
    expect(result.analysis.backend).toEqual({
      apiBaseUrl: 'http://localhost:8080', instanceId: 'instance-one', analysisId: validResponse.id,
    });
  });

  it('maps backend fields into the UI analysis record', async () => {
    const record = await toAnalysisRecord(validResponse, {
      filename: 'submitted.gno',
      sourceCode: 'package main',
      realmPath: 'gno.land/r/demo/vault',
    });

    expect(record.id).toBe('analysis-123');
    expect(record.riskLevel).toBe('HIGH');
    expect(record.createdAt).toBe('2026-12-13T10:00:00Z');
    expect(record.summary).toBe('Summary from backend.');
    expect(record.functions).toEqual(validResponse.functions);
    expect(record.findings).toEqual(validResponse.findings);
    expect(record.metadata.timestamp).toBe('2026-12-13T10:00:00Z');
    expect(record.metadata.analyzerVersion).toBe('0.1.0');
    expect(record.metadata.aiUsed).toBe(false);
    expect(record.metadata.parserErrors).toEqual([]);
    // Backend does not return filename; UI preserves the user-supplied filename.
    expect(record.filename).toBe('submitted.gno');
    expect(record.realmPath).toBe('gno.land/r/demo/vault');
    expect(record.mode).toBe('api');
    expect(record.disclaimer).toBe('RealmGuard disclaimer.');
    // No invented backend metadata fields.
    expect(record.metadata).not.toHaveProperty('analyzedAt');
    expect(record.metadata).not.toHaveProperty('staticRuleCount');
    expect(record.metadata).not.toHaveProperty('staticFindings');
    expect(record.metadata).not.toHaveProperty('aiFindings');
  });

  it('rejects missing required backend id with a clear validation error', async () => {
    const bad = { ...validResponse } as Record<string, unknown>;
    delete bad.id;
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
      message: expect.stringContaining('id'),
    });
  });

  it('rejects invalid risk level', async () => {
    const bad = { ...validResponse, riskLevel: 'SEVERE' };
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
      message: expect.stringContaining('riskLevel'),
    });
  });

  it('rejects malformed metadata', async () => {
    const bad = { ...validResponse, metadata: { ...validResponse.metadata, timestamp: 123 } };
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
      message: expect.stringContaining('metadata.timestamp'),
    });
  });

  const input = { filename: 'submitted.gno', sourceCode: 'package main', realmPath: 'local context' };
  const settings = { apiBaseUrl: 'http://localhost:8080/', network: 'testnet', fallbackToDemo: true } as const;

  it('posts the source and returns an API-mode report', async () => {
    const response = {
      ...validResponse,
      functions: [],
      findings: [],
      metadata: { ...validResponse.metadata, timestamp: '2026-12-13T10:00:00.123456789Z' },
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
    vi.stubGlobal('fetch', fetchMock);

    const outcome = await runAnalysis(input, settings);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('http://localhost:8080/api/analyze', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ filename: input.filename, sourceCode: input.sourceCode }),
    }));
    expect(outcome).toMatchObject({
      source: 'api',
      analysis: {
        mode: 'api',
        filename: input.filename,
        createdAt: response.metadata.timestamp,
        functions: [],
        findings: [],
        metadata: { parserErrors: [] },
      },
    });
    expect(outcome.notice).toBeUndefined();
  });

  it.each([
    ['id', { ...validResponse, id: '  ' }],
    ['disclaimer', { ...validResponse, disclaimer: '' }],
    ['disclaimer', { ...validResponse, disclaimer: '  ' }],
    ['metadata.timestamp', { ...validResponse, metadata: { ...validResponse.metadata, timestamp: 'tomorrow' } }],
    ['metadata.timestamp', { ...validResponse, metadata: { ...validResponse.metadata, timestamp: '2026-02-30T10:00:00Z' } }],
    ['functions[0].line', { ...validResponse, functions: [{ ...validResponse.functions[0], line: 1.5 }] }],
    ['findings[0].confidence', { ...validResponse, findings: [{ ...validResponse.findings[0], confidence: 'Unknown' }] }],
  ])('reports invalid %s without demo fallback', async (field, response) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => response }));

    await expect(runAnalysis(input, settings)).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining(field),
    });
  });

  it('reports malformed JSON as a response error without demo fallback', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => JSON.parse('<html>'),
    }));

    await expect(runAnalysis(input, settings)).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining('malformed JSON'),
    });
  });

  it.each([400, 413, 422])('propagates HTTP %i even with demo fallback enabled', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => ({ error: 'Input rejected.' }),
    }));

    await expect(runAnalysis(input, settings)).rejects.toMatchObject({
      status,
      message: expect.stringContaining('Input rejected.'),
    });
  });

  it('preserves a local fingerprint failure after a successful response', async () => {
    const error = new Error('Local digest failed');
    vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockRejectedValue(error) } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => validResponse }));

    await expect(runAnalysis(input, settings)).rejects.toBe(error);
  });

  it('allows demo fallback for an HTTP 503', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service unavailable.' }),
    }));

    await expect(runAnalysis(input, settings)).resolves.toMatchObject({
      source: 'demo',
      analysis: { mode: 'demo' },
      notice: expect.stringContaining('Service unavailable.'),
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
