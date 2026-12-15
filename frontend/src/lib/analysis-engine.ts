import {
  DEMO_ANALYSIS_DELAY_MS,
  DEMO_ANALYZER_VERSION,
  DISCLAIMER_TEXT,
  MAX_SOURCE_BYTES,
  MAX_SOURCE_BYTES_LABEL,
  MAX_SOURCE_LIMIT_SUMMARY,
  MAX_SOURCE_LINES,
} from '@/constants/analysis';
import { analyzeSource, ApiError, normalizeBaseUrl } from '@/lib/api-client';
import { reportFingerprint } from '@/lib/fingerprint';
import { countSourceLines, pluralize, severityToRisk } from '@/lib/format';
import type {
  AnalysisOutcome,
  AnalysisRecord,
  AnalyzeInput,
  ApiAnalyzeResponse,
  AppSettings,
  Finding,
  FunctionInfo,
  Severity,
} from '@/types';

export class AnalysisInputError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AnalysisInputError';
    this.status = status;
  }
}

export function validateSourceInput(source: string): void {
  if (!source.trim()) {
    throw new AnalysisInputError(
      'Paste contract source or upload a .gno file to start an analysis.',
    );
  }

  // Use UTF-8 byte length (not JS string length/code units) to match backend MAX_SOURCE_BYTES.
  const bytes = new TextEncoder().encode(source).byteLength;
  if (bytes > MAX_SOURCE_BYTES) {
    throw new AnalysisInputError(
      `The selected source is ${bytes.toLocaleString('en-US')} bytes. The backend limit is ${MAX_SOURCE_BYTES_LABEL} (${MAX_SOURCE_BYTES.toLocaleString('en-US')} bytes).`,
      413,
    );
  }

  const lines = countSourceLines(source);
  if (lines > MAX_SOURCE_LINES) {
    throw new AnalysisInputError(
      `The selected source has ${lines.toLocaleString('en-US')} lines. The backend limit is ${MAX_SOURCE_LINES.toLocaleString('en-US')} lines.`,
      413,
    );
  }
}

function toUserFacingApiError(error: unknown): Error {
  if (error instanceof ApiError) {
    if (error.status === 413) {
      return new AnalysisInputError(
        `${error.message} Backend limit: ${MAX_SOURCE_LIMIT_SUMMARY} (default).`,
        413,
      );
    }
    return error;
  }
  if (error instanceof Error) return error;
  return new Error('The analysis could not be completed. Try again.');
}

const severityRank: Record<Severity, number> = {
  Critical: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Informational: 1,
};

function highestSeverity(findings: Finding[]): Severity {
  return findings.reduce<Severity>(
    (highest, finding) =>
      severityRank[finding.severity] > severityRank[highest]
        ? finding.severity
        : highest,
    'Informational',
  );
}

function extractFunctions(source: string): FunctionInfo[] {
  const functions: FunctionInfo[] = [];
  const lines = source.split(/\r\n|\r|\n/);

  lines.forEach((line, index) => {
    const match = /^\s*func\s+([A-Za-z_]\w*)\s*\(/.exec(line);

    if (!match) {
      return;
    }

    const name = match[1];
    const exported = /^[A-Z]/.test(name);

    functions.push({
      name,
      sensitive: exported,
      line: index + 1,
      description: exported
        ? 'Exported function — likely callable from other realms'
        : 'Unexported helper function',
    });
  });

  if (functions.length === 0) {
    functions.push({
      name: 'package',
      sensitive: false,
      line: 1,
      description: 'No function declarations were detected in this source.',
    });
  }

  return functions;
}

function createFindings(
  source: string,
  filename: string,
  functions: FunctionInfo[],
): Finding[] {
  const findings: Finding[] = [];
  const firstFunction = functions.find((fn) => fn.name !== 'package');
  const transferMatch =
    /token\.Transfer\s*\([^)]*\)[\s\S]{0,240}?balances\[[^\]]+\]\s*[-+]?=/.exec(
      source,
    );

  if (transferMatch) {
    const upToMatch = source.slice(0, transferMatch.index);
    const line = upToMatch.split(/\r\n|\r|\n/).length;
    const functionName = firstFunction?.name ?? 'Withdraw';

    findings.push({
      id: 'RG-002-f1',
      title: 'State update after external call',
      severity: 'Critical',
      source: 'both',
      file: filename,
      line,
      function: functionName,
      evidence: transferMatch[0].split(/\r\n|\r|\n/).slice(-1)[0].trim(),
      explanation:
        'The contract performs an external token transfer before updating its own balance state. A re-entrant call can observe the stale balance and repeat the withdrawal.',
      recommendation:
        'Apply checks-effects-interactions: debit the caller balance before the external transfer, and add a reentrancy guard.',
      confidence: 'High',
    });
  }

  if (!/PrevRealm|PreviousRealm/.test(source)) {
    const functionLine = firstFunction
      ? source.split(/\r\n|\r|\n/)[firstFunction.line - 1]?.trim()
      : undefined;

    findings.push({
      id: 'RG-001-f1',
      title: 'Missing caller check',
      severity: 'High',
      source: 'static',
      file: filename,
      line: firstFunction?.line ?? 1,
      function: firstFunction?.name ?? 'package',
      evidence: functionLine ?? '',
      explanation:
        'The source declares exported functions but never derives the caller with std.PrevRealm or std.PreviousRealm. Realm-to-realm calls may mutate state without authorization.',
      recommendation:
        'Derive the caller with std.PrevRealm().Addr() and verify it before mutating realm state.',
      confidence: 'Medium',
    });
  }

  if (/\bfor\b[\s\S]{0,80}\brange\b/.test(source)) {
    const loopIndex = source.search(/\bfor\b[\s\S]{0,80}\brange\b/);
    const line = source.slice(0, loopIndex).split(/\r\n|\r|\n/).length;

    findings.push({
      id: 'RG-004-f1',
      title: 'Unbounded loop',
      severity: 'Medium',
      source: 'static',
      file: filename,
      line,
      function: firstFunction?.name ?? 'package',
      evidence: source.split(/\r\n|\r|\n/)[line - 1]?.trim(),
      explanation:
        'A loop iterates over a collection whose size is not bounded in this function. Large state can exceed the transaction gas limit and block execution.',
      recommendation:
        'Bound the iteration count or process entries in batches with an explicit cursor.',
      confidence: 'Medium',
    });
  }

  if (/\bfunc\s+Render\b/.test(source) && /"\s*\+\s*\w|ufmt\.Sprintf/.test(source)) {
    findings.push({
      id: 'RG-005-f1',
      title: 'Render input injection',
      severity: 'Medium',
      source: 'ai',
      file: filename,
      line: source.split(/\r\n|\r|\n/).findIndex((line) => /func\s+Render/.test(line)) + 1,
      function: 'Render',
      evidence: '"# " + listing.Name',
      explanation:
        'Render interpolates user-controlled values into Markdown without escaping metacharacters.',
      recommendation:
        'Escape Markdown control characters and validate user-controlled strings when they are stored.',
      confidence: 'Medium',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'RG-000-f1',
      title: 'No high-confidence issues detected',
      severity: 'Informational',
      source: 'static',
      file: filename,
      line: 1,
      function: firstFunction?.name ?? 'package',
      evidence: source.split(/\r\n|\r|\n/)[0]?.trim() ?? '',
      explanation:
        'The demo static checks did not detect caller authorization gaps, unbounded iteration, external-call ordering issues, or render injection.',
      recommendation:
        'This is not a guarantee of safety. Review trust boundaries and fund flows manually before deploying.',
      confidence: 'Low',
    });
  }

  return findings.slice(0, 5);
}

function buildSummary(filename: string, findings: Finding[], risk: AnalysisRecord['riskLevel']): string {
  const reviewable = findings.filter(
    (finding) => finding.severity !== 'Informational',
  );
  const critical = findings.find((finding) => finding.severity === 'Critical');

  if (critical) {
    return `Static analysis completed for ${filename}. ${reviewable.length} ${pluralize(
      reviewable.length,
      'finding requires',
      'findings require',
    )} review, including a critical reentrancy pattern in ${critical.function}().`;
  }

  if (reviewable.length === 0) {
    return `Static analysis completed for ${filename}. No high-confidence issues were detected in the demo rule engine.`;
  }

  return `Static analysis completed for ${filename}. ${reviewable.length} ${pluralize(
    reviewable.length,
    'finding requires',
    'findings require',
  )} developer review (${risk.toLowerCase()} risk).`;
}

function createId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Pure-ish demo analysis builder (no artificial delay) — useful for tests. */
export async function createDemoAnalysis(
  input: AnalyzeInput,
): Promise<AnalysisRecord> {
  const filename = input.filename || 'contract.gno';
  const functions = extractFunctions(input.sourceCode);
  const findings = createFindings(input.sourceCode, filename, functions);
  const severity = highestSeverity(findings);
  const riskLevel = findings.every((finding) => finding.severity === 'Informational')
    ? 'INFO'
    : severityToRisk(severity);
  const createdAt = new Date().toISOString();
  const fingerprint = await reportFingerprint({
    filename,
    sourceCode: input.sourceCode,
    findings,
    functions,
  });

  return {
    id: createId(),
    filename,
    realmPath: input.realmPath?.trim() || 'Pasted source',
    createdAt,
    riskLevel,
    summary: buildSummary(filename, findings, riskLevel),
    findings,
    functions,
    metadata: {
      analyzerVersion: DEMO_ANALYZER_VERSION,
      parserErrors: [],
      aiUsed: false,
      timestamp: createdAt,
    },
    disclaimer: DISCLAIMER_TEXT,
    fingerprint: fingerprint.digest,
    fingerprintAlgorithm: fingerprint.algorithm,
    mode: 'demo',
  };
}

export async function toAnalysisRecord(
  response: ApiAnalyzeResponse,
  input: AnalyzeInput,
): Promise<AnalysisRecord> {
  const filename = input.filename;
  const fingerprint = await reportFingerprint({
    id: response.id,
    filename,
    analyzerVersion: response.metadata.analyzerVersion,
    riskLevel: response.riskLevel,
    summary: response.summary,
    functions: response.functions,
    findings: response.findings,
    metadata: response.metadata,
    disclaimer: response.disclaimer,
  });

  return {
    id: response.id,
    filename,
    realmPath: input.realmPath?.trim() || 'Pasted source',
    createdAt: response.metadata.timestamp,
    riskLevel: response.riskLevel,
    summary: response.summary,
    findings: response.findings,
    functions: response.functions,
    metadata: {
      analyzerVersion: response.metadata.analyzerVersion,
      parserErrors: response.metadata.parserErrors,
      aiUsed: response.metadata.aiUsed,
      timestamp: response.metadata.timestamp,
    },
    disclaimer: response.disclaimer,
    fingerprint: fingerprint.digest,
    fingerprintAlgorithm: fingerprint.algorithm,
    mode: 'api',
  };
}

function delay(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

/**
 * Runs an analysis against the live backend when configured, otherwise uses the
 * local demo engine. With fallback enabled, transport failures, timeouts, and
 * HTTP 502/503/504 can switch to demo. Contract and local failures propagate.
 */
export async function runAnalysis(
  input: AnalyzeInput,
  settings: AppSettings,
): Promise<AnalysisOutcome> {
  validateSourceInput(input.sourceCode);

  if (settings.apiBaseUrl.trim()) {
    let response: ApiAnalyzeResponse;
    let instanceId = '';
    try {
      response = await analyzeSource(settings.apiBaseUrl, input, (id) => { instanceId = id; });
    } catch (error) {
      const userError = toUserFacingApiError(error);
      if (!settings.fallbackToDemo || !(error instanceof ApiError && error.demoEligible)) {
        throw userError;
      }

      await delay(DEMO_ANALYSIS_DELAY_MS);

      return {
        analysis: await createDemoAnalysis(input),
        source: 'demo',
        notice: `${userError.message} Showing a local demo analysis instead (not a live backend result).`,
      };
    }

    const analysis = await toAnalysisRecord(response, input);
    if (instanceId) {
      analysis.backend = {
        apiBaseUrl: normalizeBaseUrl(settings.apiBaseUrl),
        instanceId,
        analysisId: response.id,
      };
    }
    return { analysis, source: 'api' };
  }

  await delay(DEMO_ANALYSIS_DELAY_MS);
  return {
    analysis: await createDemoAnalysis(input),
    source: 'demo',
  };
}

export function completionMessage(analysis: AnalysisRecord): string {
  const critical = analysis.findings.find(
    (finding) =>
      finding.severity === 'Critical' && /reentrancy|external call/i.test(finding.title),
  );

  if (critical) {
    return `Analysis complete: 1 critical reentrancy pattern detected in ${critical.function}().`;
  }

  const reviewable = analysis.findings.filter(
    (finding) => finding.severity !== 'Informational',
  );

  if (reviewable.length === 0) {
    return 'Analysis complete: no high-confidence issues detected.';
  }

  return `Analysis complete: ${reviewable.length} ${pluralize(
    reviewable.length,
    'finding',
  )} detected. Open the report to review severity and remediation.`;
}
