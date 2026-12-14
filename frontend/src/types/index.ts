export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';

export type Confidence = 'High' | 'Medium' | 'Low';

export type FindingSource = 'static' | 'ai' | 'both';

export type Network = 'testnet' | 'mainnet';

export type InputMode = 'paste' | 'upload';

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  source: FindingSource;
  file: string;
  line: number;
  function: string;
  evidence: string;
  explanation: string;
  recommendation: string;
  confidence: Confidence;
}

export interface FunctionInfo {
  name: string;
  sensitive: boolean;
  line: number;
  description: string;
}

export interface AnalysisMetadata {
  analyzerVersion: string;
  parserErrors: string[];
  aiUsed: boolean;
  /** ISO timestamp used by the UI (mapped from backend metadata.analyzedAt for live responses). */
  timestamp: string;
  /** Backend metadata fields preserved for live API responses. */
  staticRuleCount?: number;
  staticFindings?: number;
  aiFindings?: number;
  analyzedAt?: string;
}

/** Raw response metadata from `POST /api/analyze` (backend source of truth). */
export interface ApiAnalyzeMetadata {
  analyzedAt: string;
  staticRuleCount: number;
  staticFindings: number;
  aiFindings: number;
  aiUsed: boolean;
  parserErrors: string[];
}

/** Raw response from `POST /api/analyze`. Mirrors backend/internal/models/models.go. */
export interface ApiAnalyzeResponse {
  analysisId: string;
  filename: string;
  analyzerVersion: string;
  riskClassification: RiskLevel;
  summary: string;
  functions: FunctionInfo[];
  findings: Finding[];
  metadata: ApiAnalyzeMetadata;
  disclaimer: string;
}

/** Backward-compatible alias for the raw backend analyze response. */
export type AnalyzeResponse = ApiAnalyzeResponse;

/** Normalized report used by the UI. */
export interface AnalysisRecord {
  id: string;
  filename: string;
  realmPath: string;
  createdAt: string;
  riskLevel: RiskLevel;
  summary: string;
  findings: Finding[];
  functions: FunctionInfo[];
  metadata: AnalysisMetadata;
  disclaimer: string;
  fingerprint: string;
  mode: 'api' | 'demo';
}

export interface AnalyzeInput {
  filename: string;
  sourceCode: string;
  realmPath?: string;
}

export interface AnalysisOutcome {
  analysis: AnalysisRecord;
  source: 'api' | 'demo';
  notice?: string;
}

export interface HealthResponse {
  status: string;
  version: string;
  gnoRpc: string;
  gemini: string;
}

export interface ExplainRequest {
  analysisId: string;
  question: string;
}

export interface ExplainResponse {
  answer: string;
}

export interface PublishRequest {
  analysisId: string;
}

export interface PublishResponse {
  txHash: string;
  reportHash: string;
  sourceHash: string;
  network: string;
  explorerUrl: string;
}

export interface VerifyResponse {
  found: boolean;
  reportHash: string;
  sourceHash: string;
  analyzerVersion: string;
  riskClassification: string;
  publisher: string;
  publishedAt: number;
}

export interface ApiErrorBody {
  error: string;
  code: number;
}

export interface AppSettings {
  apiBaseUrl: string;
  network: Network;
  fallbackToDemo: boolean;
}

export interface SampleContract {
  id: string;
  filename: string;
  realmPath: string;
  title: string;
  description: string;
  riskLevel: RiskLevel;
  code: string;
}

export interface AnalyzerRule {
  id: string;
  title: string;
  severity: Severity;
  summary: string;
}

export type DocumentTitle = string;
