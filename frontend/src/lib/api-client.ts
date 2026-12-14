import { API_TIMEOUT_MS } from '@/constants/analysis';
import { isRiskLevel } from '@/lib/format';
import type {
  AnalyzeInput,
  ApiAnalyzeResponse,
  ApiErrorBody,
  ExplainResponse,
  Finding,
  FunctionInfo,
  HealthResponse,
  VerifyResponse,
} from '@/types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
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
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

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

      try {
        body = (await response.json()) as ApiErrorBody;
      } catch {
        // Some proxy errors do not carry a JSON body.
      }

      throw new ApiError(
        body?.error ||
          `RealmGuard API request failed with status ${response.status}.`,
        response.status,
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('The RealmGuard API request timed out.', 408);
    }

    throw new ApiError(
      'Unable to reach the RealmGuard API. Check the endpoint and CORS configuration.',
    );
  } finally {
    clearTimeout(timeout);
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
  const analysisId = expectString(response.analysisId, 'analysisId');
  const filename = expectString(response.filename, 'filename');
  const analyzerVersion = expectString(response.analyzerVersion, 'analyzerVersion');
  const riskClassification = expectString(response.riskClassification, 'riskClassification');
  const summary = expectString(response.summary, 'summary');
  expectString(response.disclaimer, 'disclaimer');

  if (!isRiskLevel(riskClassification)) {
    throw new ApiError('The API returned an invalid analyze response (riskClassification).', 502);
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

  expectString(metadata.analyzedAt, 'metadata.analyzedAt');
  expectInteger(metadata.staticRuleCount, 'metadata.staticRuleCount');
  expectInteger(metadata.staticFindings, 'metadata.staticFindings');
  expectInteger(metadata.aiFindings, 'metadata.aiFindings');
  expectBoolean(metadata.aiUsed, 'metadata.aiUsed');
  expectStringArray(metadata.parserErrors, 'metadata.parserErrors');

  // Basic semantic checks for key identifiers.
  if (!analysisId.trim() || !filename.trim() || !analyzerVersion.trim() || !summary.trim()) {
    throw new ApiError('The API returned an incomplete analyze response (empty required field).', 502);
  }
}

export async function analyzeSource(
  baseUrl: string,
  input: AnalyzeInput,
): Promise<ApiAnalyzeResponse> {
  const response = await request<unknown>(baseUrl, '/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: input.filename,
      sourceCode: input.sourceCode,
    }),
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
): Promise<ExplainResponse> {
  const response = await request<Partial<ExplainResponse>>(baseUrl, '/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysisId, question }),
  });

  if (typeof response.answer !== 'string') {
    throw new ApiError('The API returned an incomplete explanation.', 502);
  }

  return response as ExplainResponse;
}

export async function verifyReport(
  baseUrl: string,
  reportHash: string,
): Promise<VerifyResponse> {
  return request<VerifyResponse>(
    baseUrl,
    `/api/registry/verify/${encodeURIComponent(reportHash)}`,
  );
}
