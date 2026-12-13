import { API_TIMEOUT_MS } from '@/constants/analysis';
import { isRiskLevel } from '@/lib/format';
import type {
  AnalyzeInput,
  AnalyzeResponse,
  ApiErrorBody,
  ExplainResponse,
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

function isFindingArray(value: unknown): boolean {
  return Array.isArray(value);
}

function assertAnalyzeResponse(value: unknown): asserts value is AnalyzeResponse {
  if (!value || typeof value !== 'object') {
    throw new ApiError('The API returned an unexpected analyze response.', 502);
  }

  const response = value as Partial<AnalyzeResponse>;

  if (
    typeof response.id !== 'string' ||
    typeof response.summary !== 'string' ||
    !isRiskLevel(response.riskLevel) ||
    !isFindingArray(response.findings) ||
    !isFindingArray(response.functions) ||
    !response.metadata ||
    typeof response.metadata.analyzerVersion !== 'string'
  ) {
    throw new ApiError('The API returned an incomplete analyze response.', 502);
  }
}

export async function analyzeSource(
  baseUrl: string,
  input: AnalyzeInput,
): Promise<AnalyzeResponse> {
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
