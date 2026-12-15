package models

import "time"

const (
	AnalyzerVersion = "0.1.0"
	DisclaimerText  = "RealmGuard provides AI-assisted code understanding and security review. This is not a formal audit and does not guarantee that the contract is safe or free of vulnerabilities. All findings require developer verification."
)

type AnalyzeRequest struct {
	Filename   string `json:"filename" binding:"required"`
	SourceCode string `json:"sourceCode" binding:"required"`
}

type FunctionInfo struct {
	Name        string `json:"name"`
	Sensitive   bool   `json:"sensitive"`
	Line        int    `json:"line"`
	Description string `json:"description"`
}

type Finding struct {
	ID             string `json:"id"`
	Title          string `json:"title"`
	Severity       string `json:"severity"` // Critical|High|Medium|Low|Informational
	Source         string `json:"source"`   // static|ai|both
	File           string `json:"file"`
	Line           int    `json:"line"`
	Function       string `json:"function"`
	Evidence       string `json:"evidence"`
	Explanation    string `json:"explanation"`
	Recommendation string `json:"recommendation"`
	Confidence     string `json:"confidence"` // High|Medium|Low
}

type Metadata struct {
	AnalyzerVersion string    `json:"analyzerVersion"`
	ParserErrors    []string  `json:"parserErrors"`
	AIUsed          bool      `json:"aiUsed"`
	Timestamp       time.Time `json:"timestamp"`
}

type AnalyzeResponse struct {
	ID         string         `json:"id"`
	Summary    string         `json:"summary"`
	RiskLevel  string         `json:"riskLevel"` // CRITICAL|HIGH|MEDIUM|LOW|INFO
	Functions  []FunctionInfo `json:"functions"`
	Findings   []Finding      `json:"findings"`
	Metadata   Metadata       `json:"metadata"`
	Disclaimer string         `json:"disclaimer"`
}

type ExplainRequest struct {
	AnalysisID string `json:"analysisId" binding:"required"`
	Question   string `json:"question" binding:"required"`
}

type ExplainResponse struct {
	Answer string `json:"answer"`
}

type HealthResponse struct {
	Status  string `json:"status"`
	Version string `json:"version"`
	GnoRPC  string `json:"gnoRpc"`
	Gemini  string `json:"gemini"`
}

const BackendInstanceHeader = "X-RealmGuard-Instance-ID"

type CapabilitiesResponse struct {
	InstanceID string               `json:"instanceId"`
	AIMode     string               `json:"aiMode"`
	Registry   RegistryCapabilities `json:"registry"`
}

type RegistryCapabilities struct {
	Enabled        bool   `json:"enabled"`
	PublishEnabled bool   `json:"publishEnabled"`
	Environment    string `json:"environment"`
	RealmPath      string `json:"realmPath"`
}

type PublishRequest struct {
	AnalysisID string `json:"analysisId" binding:"required"`
}

type PublishResponse struct {
	TxHash      string `json:"txHash"`
	ReportHash  string `json:"reportHash"`
	SourceHash  string `json:"sourceHash"`
	Network     string `json:"network"`
	ExplorerURL string `json:"explorerUrl"`
}

type VerifyResponse struct {
	Found              bool   `json:"found"`
	ReportHash         string `json:"reportHash"`
	SourceHash         string `json:"sourceHash"`
	AnalyzerVersion    string `json:"analyzerVersion"`
	RiskClassification string `json:"riskClassification"`
	Publisher          string `json:"publisher"`
	PublishedAt        int64  `json:"publishedAt"`
}

type ErrorResponse struct {
	Error string `json:"error"`
	Code  int    `json:"code"`
}
