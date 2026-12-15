import { API_TIMEOUT_MS } from '@/constants/analysis';
import { isRiskLevel } from '@/lib/format';
import type {
  AnalysisBackend,
  AnalysisRecord,
  AnalyzeInput,
  ApiAnalyzeResponse,
  ApiErrorBody,
  BackendCapabilities,
  ExplainResponse,
  Finding,
  FunctionInfo,
  HealthResponse,
  PublishResponse,
  VerifyResponse,
} from '@/types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0, readonly demoEligible = false, readonly malformed = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function withApiPath(baseUrl: string, path: string): string {
  return `${normalizeBaseUrl(baseUrl)}${path.startsWith('/') ? path : `/${path}`}`;
}

async function request<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  options: { onResponse?: (response: Response) => void; privateErrors?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, API_TIMEOUT_MS);
  init.signal?.addEventListener('abort', abort, { once: true });
  if (init.signal?.aborted) abort();

  try {
    const response = await fetch(withApiPath(baseUrl, path), {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...init.headers,
      },
    });

    if (!response.ok) {
      let body: ApiErrorBody | undefined;

      if (!options.privateErrors) {
        try {
          body = (await response.json()) as ApiErrorBody;
        } catch {
          // Some proxy errors do not carry a JSON body.
        }
      }

      throw new ApiError(
        typeof body?.error === 'string' && body.error.trim() ? body.error :
          `RealmGuard API request failed with status ${response.status}.`,
        response.status,
        [502, 503, 504].includes(response.status),
      );
    }

    try {
      const body = (await response.json()) as T;
      options.onResponse?.(response);
      return body;
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new ApiError('The RealmGuard API returned an unreadable or malformed JSON response.', 502, false, true);
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (controller.signal.aborted) {
      throw new ApiError('The RealmGuard API request timed out.', 408, true);
    }

    throw new ApiError(
      'Unable to reach the RealmGuard API. Check the endpoint and CORS configuration.',
      0,
      true,
    );
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', abort);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new ApiError(`The API returned an invalid analyze response (${label}).`, 502);
  }
  return value;
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new ApiError(`The API returned an invalid analyze response (${label}).`, 502);
  }
  return value;
}

function expectBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new ApiError(`The API returned an invalid analyze response (${label}).`, 502);
  }
  return value;
}

function expectInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new ApiError(`The API returned an invalid analyze response (${label}).`, 502);
  }
  return value;
}

function expectStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new ApiError(`The API returned an invalid analyze response (${label}).`, 502);
  }
  return value;
}

function parseFunctionInfo(value: unknown, index: number): FunctionInfo {
  const fn = expectRecord(value, `functions[${index}]`);
  return {
    name: expectString(fn.name, `functions[${index}].name`),
    sensitive: expectBoolean(fn.sensitive, `functions[${index}].sensitive`),
    line: expectInteger(fn.line, `functions[${index}].line`),
    description: expectString(fn.description, `functions[${index}].description`),
  };
}

function parseFinding(value: unknown, index: number): Finding {
  const f = expectRecord(value, `findings[${index}]`);
  const severity = expectString(f.severity, `findings[${index}].severity`);
  const source = expectString(f.source, `findings[${index}].source`);
  const confidence = expectString(f.confidence, `findings[${index}].confidence`);
  if (!['Critical', 'High', 'Medium', 'Low', 'Informational'].includes(severity)) {
    throw new ApiError(`The API returned an invalid analyze response (findings[${index}].severity).`, 502);
  }
  if (!['static', 'ai', 'both'].includes(source)) {
    throw new ApiError(`The API returned an invalid analyze response (findings[${index}].source).`, 502);
  }
  if (!['High', 'Medium', 'Low'].includes(confidence)) {
    throw new ApiError(`The API returned an invalid analyze response (findings[${index}].confidence).`, 502);
  }
  return {
    id: expectString(f.id, `findings[${index}].id`),
    title: expectString(f.title, `findings[${index}].title`),
    severity: severity as Finding['severity'],
    source: source as Finding['source'],
    file: expectString(f.file, `findings[${index}].file`),
    line: expectInteger(f.line, `findings[${index}].line`),
    function: expectString(f.function, `findings[${index}].function`),
    evidence: expectString(f.evidence, `findings[${index}].evidence`),
    explanation: expectString(f.explanation, `findings[${index}].explanation`),
    recommendation: expectString(f.recommendation, `findings[${index}].recommendation`),
    confidence: confidence as Finding['confidence'],
  };
}

function assertAnalyzeResponse(value: unknown): asserts value is ApiAnalyzeResponse {
  const response = expectRecord(value, 'body');

  const metadata = expectRecord(response.metadata, 'metadata');
  const id = expectString(response.id, 'id');
  const summary = expectString(response.summary, 'summary');
  const riskLevel = expectString(response.riskLevel, 'riskLevel');
  const disclaimer = expectString(response.disclaimer, 'disclaimer');

  if (!isRiskLevel(riskLevel)) {
    throw new ApiError('The API returned an invalid analyze response (riskLevel).', 502);
  }
  if (!Array.isArray(response.functions)) {
    throw new ApiError('The API returned an invalid analyze response (functions).', 502);
  }
  if (!Array.isArray(response.findings)) {
    throw new ApiError('The API returned an invalid analyze response (findings).', 502);
  }

  // Validate nested structures (throws on malformed data).
  response.functions.forEach(parseFunctionInfo);
  response.findings.forEach(parseFinding);

  const analyzerVersion = expectString(metadata.analyzerVersion, 'metadata.analyzerVersion');
  expectBoolean(metadata.aiUsed, 'metadata.aiUsed');
  expectStringArray(metadata.parserErrors, 'metadata.parserErrors');
  const timestamp = expectString(metadata.timestamp, 'metadata.timestamp');
  // Go time.Time uses RFC 3339, with optional fractional seconds.
  const date = timestamp.slice(0, 10);
  const midnight = new Date(date);
  if (
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(timestamp) ||
    !Number.isFinite(Date.parse(timestamp)) ||
    !Number.isFinite(midnight.getTime()) ||
    midnight.toISOString().slice(0, 10) !== date
  ) {
    throw new ApiError('The API returned an invalid analyze response (metadata.timestamp).', 502);
  }

  // Basic semantic checks for key identifiers.
  for (const [field, value] of Object.entries({ id, summary, 'metadata.analyzerVersion': analyzerVersion, disclaimer })) {
    if (!value.trim()) {
      throw new ApiError(`The API returned an incomplete analyze response (empty ${field}).`, 502);
    }
  }
}

export async function analyzeSource(
  baseUrl: string,
  input: AnalyzeInput,
  onInstance?: (instanceId: string) => void,
): Promise<ApiAnalyzeResponse> {
  const response = await request<unknown>(baseUrl, '/api/analyze', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: input.filename,
      sourceCode: input.sourceCode,
    }),
  }, {
    onResponse: (res) => onInstance?.(res.headers?.get('X-RealmGuard-Instance-ID')?.trim() ?? ''),
  });

  assertAnalyzeResponse(response);
  return response;
}

export async function fetchHealth(baseUrl: string): Promise<HealthResponse> {
  const response = await request<Partial<HealthResponse>>(baseUrl, '/api/health');

  if (
    typeof response.status !== 'string' ||
    typeof response.version !== 'string' ||
    typeof response.gnoRpc !== 'string' ||
    typeof response.gemini !== 'string'
  ) {
    throw new ApiError('The API returned an incomplete health response.', 502);
  }

  return response as HealthResponse;
}

export async function askQuestion(
  baseUrl: string,
  analysisId: string,
  question: string,
  signal?: AbortSignal,
): Promise<ExplainResponse> {
  const response = await request<Partial<ExplainResponse>>(baseUrl, '/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysisId, question }),
    redirect: 'error',
    signal,
  });

  if (!isRecord(response) || typeof response.answer !== 'string' || !response.answer.trim()) {
    throw new ApiError('The API returned an incomplete explanation.', 502);
  }

  return response as ExplainResponse;
}

function malformedResponse(route: string) {
  return new ApiError(`The API returned a malformed ${route} response.`, 502, false, true);
}

export async function fetchCapabilities(baseUrl: string, signal?: AbortSignal): Promise<BackendCapabilities> {
  const value = await request<unknown>(baseUrl, '/api/capabilities', { cache: 'no-store', redirect: 'error', signal });
  if (
    !isRecord(value) || typeof value.instanceId !== 'string' || !value.instanceId.trim() ||
    (value.aiMode !== 'mock' && value.aiMode !== 'gemini') || !isRecord(value.registry)
  ) throw malformedResponse('capabilities');

  const { enabled, publishEnabled, environment, realmPath } = value.registry;
  if (
    typeof enabled !== 'boolean' || typeof publishEnabled !== 'boolean' ||
    (publishEnabled && !enabled) || typeof realmPath !== 'string' ||
    (environment !== 'local' && environment !== 'testnet' && environment !== 'mainnet' && environment !== 'unknown')
  ) throw malformedResponse('capabilities');

  return {
    instanceId: value.instanceId,
    aiMode: value.aiMode,
    registry: { enabled, publishEnabled, environment, realmPath },
  };
}

export const REANALYZE = 'Reanalyze with the configured backend before using this action.';

export function currentAnalysisBackend(analysis: AnalysisRecord, baseUrl: string): AnalysisBackend | undefined {
  const backend = analysis.backend;
  if (analysis.mode === 'api' && !analysis.sample && backend?.instanceId &&
      backend.analysisId === analysis.id && backend.apiBaseUrl === normalizeBaseUrl(baseUrl)) {
    return backend;
  }
}

export function canPublishLocally(baseUrl: string, capabilities: BackendCapabilities): boolean {
  if (!capabilities.registry.enabled || !capabilities.registry.publishEnabled ||
      capabilities.registry.environment !== 'local' || !capabilities.registry.realmPath) return false;

  try {
    const url = new URL(baseUrl);
    return ['http:', 'https:'].includes(url.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function isCanonicalHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
}

export async function publishReport(
  backend: AnalysisBackend,
  capabilities: BackendCapabilities,
  token: string,
): Promise<PublishResponse> {
  if (!token.trim() || backend.instanceId !== capabilities.instanceId || !canPublishLocally(backend.apiBaseUrl, capabilities)) {
    throw new ApiError('Publish is unavailable for this report and backend.', 403);
  }
  const value = await request<unknown>(backend.apiBaseUrl, '/api/registry/publish', {
    method: 'POST',
    redirect: 'error',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ analysisId: backend.analysisId }),
  }, { privateErrors: true });

  if (
    !isRecord(value) || Object.values(value).some((field) => typeof field === 'string' && field.includes(token)) ||
    !isCanonicalHash(value.txHash) || !isCanonicalHash(value.reportHash) ||
    !isCanonicalHash(value.sourceHash) || (value.network !== 'testnet' && value.network !== 'mainnet') ||
    typeof value.explorerUrl !== 'string' || !value.explorerUrl.trim()
  ) throw malformedResponse('Publish');

  const { txHash, reportHash, sourceHash, network, explorerUrl } = value;
  return { txHash, reportHash, sourceHash, network, explorerUrl };
}

export async function verifyReport(
  baseUrl: string,
  reportHash: string,
): Promise<VerifyResponse> {
  if (!isCanonicalHash(reportHash)) throw new ApiError('Enter a 64-character hexadecimal canonical report hash.', 400);
  const value = await request<unknown>(baseUrl, `/api/registry/verify/${encodeURIComponent(reportHash)}`, { cache: 'no-store', redirect: 'error' });
  if (
    !isRecord(value) || typeof value.found !== 'boolean' ||
    typeof value.reportHash !== 'string' || typeof value.sourceHash !== 'string' ||
    typeof value.analyzerVersion !== 'string' || typeof value.riskClassification !== 'string' ||
    typeof value.publisher !== 'string' || typeof value.publishedAt !== 'number' ||
    !Number.isSafeInteger(value.publishedAt)
  ) throw malformedResponse('Verify');

  const { found, sourceHash, analyzerVersion, riskClassification, publisher, publishedAt } = value;
  if (found) {
    if (!isCanonicalHash(value.reportHash) || !isCanonicalHash(sourceHash) || !analyzerVersion.trim() ||
        !isRiskLevel(riskClassification) || !publisher.trim() || publishedAt <= 0) throw malformedResponse('Verify');
    if (value.reportHash !== reportHash) throw new ApiError('The registry returned a different report hash.', 502);
  } else if (value.reportHash || sourceHash || analyzerVersion || riskClassification || publisher || publishedAt !== 0) {
    throw malformedResponse('Verify');
  }
  return { found, reportHash: value.reportHash, sourceHash, analyzerVersion, riskClassification, publisher, publishedAt };
}
