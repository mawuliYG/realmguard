package registry

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/gnolang/gno/gno.land/pkg/gnoclient"
	"github.com/gnolang/gno/gno.land/pkg/sdk/vm"
	"github.com/gnolang/gno/tm2/pkg/crypto/keys"
	"github.com/yourorg/realmguard/backend/internal/models"
)

const (
	defaultGasFee    = "1000000ugnot"
	defaultGasWanted = int64(5000000)
	publisherKeyName = "publisher"
	reportFieldCount = 6
)

// CanonicalizeReport returns deterministic JSON bytes for resp without mutating caller-owned slices.
func CanonicalizeReport(resp models.AnalyzeResponse) ([]byte, error) {
	cp := resp
	cp.Functions = slices.Clone(resp.Functions)
	cp.Findings = slices.Clone(resp.Findings)
	cp.Metadata.ParserErrors = slices.Clone(resp.Metadata.ParserErrors)

	slices.SortFunc(cp.Findings, compareFindings)
	slices.SortFunc(cp.Functions, compareFunctions)
	slices.Sort(cp.Metadata.ParserErrors)

	return json.Marshal(cp)
}

func compareFindings(a, b models.Finding) int {
	return cmp.Or(
		cmp.Compare(a.ID, b.ID),
		cmp.Compare(a.Line, b.Line),
		cmp.Compare(a.Title, b.Title),
		cmp.Compare(a.File, b.File),
		cmp.Compare(a.Severity, b.Severity),
		cmp.Compare(a.Function, b.Function),
		cmp.Compare(a.Source, b.Source),
		cmp.Compare(a.Confidence, b.Confidence),
		cmp.Compare(a.Evidence, b.Evidence),
		cmp.Compare(a.Explanation, b.Explanation),
		cmp.Compare(a.Recommendation, b.Recommendation),
	)
}

func compareFunctions(a, b models.FunctionInfo) int {
	if c := cmp.Or(cmp.Compare(a.Line, b.Line), cmp.Compare(a.Name, b.Name)); c != 0 {
		return c
	}
	if a.Sensitive != b.Sensitive {
		if !a.Sensitive {
			return -1
		}
		return 1
	}
	return cmp.Compare(a.Description, b.Description)
}

// ComputeHashes computes SHA-256 hex digests for the canonicalized report JSON and raw source code.
func ComputeHashes(resp models.AnalyzeResponse, sourceCode string) (reportHash string, sourceHash string, err error) {
	canonical, err := CanonicalizeReport(resp)
	if err != nil {
		return "", "", fmt.Errorf("canonicalize report: %w", err)
	}

	reportSum := sha256.Sum256(canonical)
	sourceSum := sha256.Sum256([]byte(sourceCode))
	return hex.EncodeToString(reportSum[:]), hex.EncodeToString(sourceSum[:]), nil
}

// Publish submits a Publish call to the configured Gno report_registry realm and returns the transaction hash.
func (c *Client) Publish(ctx context.Context, reportHash, sourceHash, analyzerVersion, risk string) (string, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if c.mnemonic == "" {
		return "", fmt.Errorf("deployer mnemonic is required for publishing")
	}
	if c.realmPath == "" {
		return "", fmt.Errorf("realm path is required for publishing")
	}

	kb := keys.NewInMemory()
	info, err := kb.CreateAccount(publisherKeyName, c.mnemonic, "", "", 0, 0)
	if err != nil {
		return "", fmt.Errorf("recover key from mnemonic: %w", err)
	}

	rpcClient, err := c.getRPCClient(c.effectiveTimeout(ctx))
	if err != nil {
		return "", fmt.Errorf("create gno rpc client: %w", err)
	}

	status, err := rpcClient.Status(ctx, nil)
	if err != nil {
		return "", fmt.Errorf("query node status: %w", err)
	}
	chainID := status.NodeInfo.Network
	if chainID == "" {
		chainID = c.network
	}

	signer := &gnoclient.SignerFromKeybase{
		Keybase:  kb,
		Account:  publisherKeyName,
		Password: "",
		ChainID:  chainID,
	}
	gnoClient := gnoclient.Client{
		Signer:    signer,
		RPCClient: rpcClient,
	}

	acc, _, err := gnoClient.QueryAccount(info.GetAddress())
	if err != nil {
		return "", fmt.Errorf("query publisher account: %w", err)
	}

	msg := vm.MsgCall{
		Caller:  info.GetAddress(),
		PkgPath: c.realmPath,
		Func:    "Publish",
		Args:    []string{reportHash, sourceHash, analyzerVersion, risk},
	}
	txCfg := gnoclient.BaseTxCfg{
		GasFee:         defaultGasFee,
		GasWanted:      defaultGasWanted,
		AccountNumber:  acc.AccountNumber,
		SequenceNumber: acc.Sequence,
	}

	res, err := gnoClient.Call(txCfg, msg)
	if err != nil {
		return "", fmt.Errorf("broadcast publish tx: %w", err)
	}

	return hex.EncodeToString(res.Hash), nil
}

// Verify queries the on-chain report_registry realm via QEval for the given 64-character hex reportHash.
func (c *Client) Verify(ctx context.Context, reportHash string) (*models.VerifyResponse, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if !isValidHexHash64(reportHash) {
		return nil, fmt.Errorf("invalid reportHash: must be a 64-character hex string")
	}
	if c.realmPath == "" {
		return nil, fmt.Errorf("realm path is required for verification")
	}

	rpcClient, err := c.getRPCClient(c.effectiveTimeout(ctx))
	if err != nil {
		return nil, fmt.Errorf("create gno rpc client: %w", err)
	}

	gnoClient := gnoclient.Client{
		RPCClient: rpcClient,
	}

	expr := fmt.Sprintf("GetReport(%q)", reportHash)
	raw, _, err := gnoClient.QEval(c.realmPath, expr)
	if err != nil {
		return nil, fmt.Errorf("qeval GetReport: %w", err)
	}

	return parseQEvalReport(raw)
}

func isValidHexHash64(s string) bool {
	if len(s) != 64 {
		return false
	}
	for i := 0; i < len(s); i++ {
		ch := s[i]
		isHex := (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F')
		if !isHex {
			return false
		}
	}
	return true
}

// parseQEvalReport parses Gno's QEval struct output for report_registry.Report.
func parseQEvalReport(raw string) (*models.VerifyResponse, error) {
	inner, err := extractStructBody(raw)
	if err != nil {
		return nil, err
	}

	fields := splitTopLevelCSV(inner)
	if len(fields) != reportFieldCount {
		return nil, fmt.Errorf("unexpected report field count: got %d, want %d", len(fields), reportFieldCount)
	}

	reportHash, err := parseTypedStringField(fields[0])
	if err != nil {
		return nil, fmt.Errorf("parse ReportHash: %w", err)
	}
	sourceHash, err := parseTypedStringField(fields[1])
	if err != nil {
		return nil, fmt.Errorf("parse SourceHash: %w", err)
	}
	analyzerVersion, err := parseTypedStringField(fields[2])
	if err != nil {
		return nil, fmt.Errorf("parse AnalyzerVersion: %w", err)
	}
	risk, err := parseTypedStringField(fields[3])
	if err != nil {
		return nil, fmt.Errorf("parse RiskClassification: %w", err)
	}
	publisher, err := parseTypedStringField(fields[4])
	if err != nil {
		return nil, fmt.Errorf("parse Publisher: %w", err)
	}
	publishedAt, err := parseTypedInt64Field(fields[5])
	if err != nil {
		return nil, fmt.Errorf("parse PublishedAt: %w", err)
	}

	if reportHash == "" || publishedAt == 0 {
		return &models.VerifyResponse{Found: false}, nil
	}

	return &models.VerifyResponse{
		Found:              true,
		ReportHash:         reportHash,
		SourceHash:         sourceHash,
		AnalyzerVersion:    analyzerVersion,
		RiskClassification: risk,
		Publisher:          publisher,
		PublishedAt:        publishedAt,
	}, nil
}

// extractStructBody returns the comma-separated field content inside "(struct{...} <type>)".
func extractStructBody(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	const prefix = "(struct{"
	if !strings.HasPrefix(trimmed, prefix) {
		return "", fmt.Errorf("unexpected qeval output format: %q", trimmed)
	}

	inQuote := false
	escaped := false
	braceDepth := 1
	for i := len(prefix); i < len(trimmed); i++ {
		ch := trimmed[i]
		if escaped {
			escaped = false
			continue
		}
		if inQuote {
			if ch == '\\' {
				escaped = true
			} else if ch == '"' {
				inQuote = false
			}
			continue
		}
		switch ch {
		case '"':
			inQuote = true
		case '{':
			braceDepth++
		case '}':
			braceDepth--
			if braceDepth == 0 {
				return trimmed[len(prefix):i], nil
			}
		}
	}

	return "", fmt.Errorf("unterminated struct in qeval output: %q", trimmed)
}

// splitTopLevelCSV splits comma-separated fields while respecting parentheses and quoted strings.
func splitTopLevelCSV(s string) []string {
	var fields []string
	inQuote := false
	escaped := false
	parenDepth := 0
	start := 0

	for i := 0; i < len(s); i++ {
		ch := s[i]
		if escaped {
			escaped = false
			continue
		}
		if inQuote {
			if ch == '\\' {
				escaped = true
			} else if ch == '"' {
				inQuote = false
			}
			continue
		}
		switch ch {
		case '"':
			inQuote = true
		case '(':
			parenDepth++
		case ')':
			if parenDepth > 0 {
				parenDepth--
			}
		case ',':
			if parenDepth == 0 {
				fields = append(fields, strings.TrimSpace(s[start:i]))
				start = i + 1
			}
		}
	}
	if start <= len(s) {
		fields = append(fields, strings.TrimSpace(s[start:]))
	}
	return fields
}

func splitTypedField(field string) (valPart, typePart string, err error) {
	trimmed := strings.TrimSpace(field)
	if len(trimmed) < 2 || trimmed[0] != '(' || trimmed[len(trimmed)-1] != ')' {
		return "", "", fmt.Errorf("invalid typed value %q", field)
	}
	inner := trimmed[1 : len(trimmed)-1]
	lastSpace := strings.LastIndexByte(inner, ' ')
	if lastSpace < 0 {
		return "", "", fmt.Errorf("missing type annotation in %q", field)
	}
	return strings.TrimSpace(inner[:lastSpace]), strings.TrimSpace(inner[lastSpace+1:]), nil
}

func parseTypedStringField(field string) (string, error) {
	valPart, _, err := splitTypedField(field)
	if err != nil {
		return "", err
	}
	if valPart == "" {
		return "", nil
	}
	if strings.HasPrefix(valPart, "\"") {
		unquoted, err := strconv.Unquote(valPart)
		if err != nil {
			return "", fmt.Errorf("unquote %q: %w", valPart, err)
		}
		return unquoted, nil
	}
	return valPart, nil
}

func parseTypedInt64Field(field string) (int64, error) {
	valPart, _, err := splitTypedField(field)
	if err != nil {
		return 0, err
	}
	n, err := strconv.ParseInt(valPart, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("parse int64 %q: %w", valPart, err)
	}
	return n, nil
}
