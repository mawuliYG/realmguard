package registry

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"
	"time"

	abci "github.com/gnolang/gno/tm2/pkg/bft/abci/types"
	rpcclient "github.com/gnolang/gno/tm2/pkg/bft/rpc/client"
	ctypes "github.com/gnolang/gno/tm2/pkg/bft/rpc/core/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/yourorg/realmguard/backend/internal/models"
)

type mockRPCClient struct {
	rpcclient.Client
	abciQueryFn func(ctx context.Context, path string, data []byte) (*ctypes.ResultABCIQuery, error)
	statusFn    func(ctx context.Context, heightGte *int64) (*ctypes.ResultStatus, error)
}

func (m *mockRPCClient) ABCIQuery(ctx context.Context, path string, data []byte) (*ctypes.ResultABCIQuery, error) {
	if m.abciQueryFn != nil {
		return m.abciQueryFn(ctx, path, data)
	}
	return &ctypes.ResultABCIQuery{}, nil
}

func (m *mockRPCClient) Status(ctx context.Context, heightGte *int64) (*ctypes.ResultStatus, error) {
	if m.statusFn != nil {
		return m.statusFn(ctx, heightGte)
	}
	return &ctypes.ResultStatus{}, nil
}

func TestCanonicalizeReportDeterministicAndNonMutating(t *testing.T) {
	ts := time.Date(2026, 12, 12, 15, 0, 0, 0, time.UTC)

	respA := models.AnalyzeResponse{
		ID:        "analysis-1",
		Summary:   "Summary text",
		RiskLevel: "HIGH",
		Functions: []models.FunctionInfo{
			{Name: "Withdraw", Sensitive: true, Line: 40, Description: "Withdraw funds"},
			{Name: "Deposit", Sensitive: false, Line: 15, Description: "Deposit funds"},
		},
		Findings: []models.Finding{
			{ID: "RG-002", Title: "B finding", Line: 30, Severity: "Medium"},
			{ID: "RG-001", Title: "A finding", Line: 20, Severity: "High"},
			{ID: "RG-001", Title: "Earlier line", Line: 10, Severity: "High"},
		},
		Metadata: models.Metadata{
			AnalyzerVersion: models.AnalyzerVersion,
			ParserErrors:    []string{"warn-b", "warn-a"},
			AIUsed:          true,
			Timestamp:       ts,
		},
		Disclaimer: models.DisclaimerText,
	}

	respB := models.AnalyzeResponse{
		ID:        "analysis-1",
		Summary:   "Summary text",
		RiskLevel: "HIGH",
		Functions: []models.FunctionInfo{
			{Name: "Deposit", Sensitive: false, Line: 15, Description: "Deposit funds"},
			{Name: "Withdraw", Sensitive: true, Line: 40, Description: "Withdraw funds"},
		},
		Findings: []models.Finding{
			{ID: "RG-001", Title: "Earlier line", Line: 10, Severity: "High"},
			{ID: "RG-002", Title: "B finding", Line: 30, Severity: "Medium"},
			{ID: "RG-001", Title: "A finding", Line: 20, Severity: "High"},
		},
		Metadata: models.Metadata{
			AnalyzerVersion: models.AnalyzerVersion,
			ParserErrors:    []string{"warn-a", "warn-b"},
			AIUsed:          true,
			Timestamp:       ts,
		},
		Disclaimer: models.DisclaimerText,
	}

	bytesA, err := CanonicalizeReport(respA)
	require.NoError(t, err)
	bytesB, err := CanonicalizeReport(respB)
	require.NoError(t, err)

	assert.Equal(t, bytesA, bytesB)

	hashA := sha256.Sum256(bytesA)
	hashB := sha256.Sum256(bytesB)
	assert.Equal(t, hashA, hashB)

	// Verify caller slices were not mutated.
	assert.Equal(t, "RG-002", respA.Findings[0].ID)
	assert.Equal(t, "Withdraw", respA.Functions[0].Name)
	assert.Equal(t, "warn-b", respA.Metadata.ParserErrors[0])
}

func TestComputeHashesDeterministic(t *testing.T) {
	ts := time.Date(2026, 12, 12, 15, 0, 0, 0, time.UTC)
	resp := models.AnalyzeResponse{
		ID:        "analysis-det",
		Summary:   "Deterministic check",
		RiskLevel: "LOW",
		Functions: []models.FunctionInfo{{Name: "Hello", Line: 5}},
		Findings:  []models.Finding{{ID: "RG-001", Title: "Test", Line: 5}},
		Metadata: models.Metadata{
			AnalyzerVersion: models.AnalyzerVersion,
			ParserErrors:    []string{},
			Timestamp:       ts,
		},
		Disclaimer: models.DisclaimerText,
	}
	source := "package hello\nfunc Hello() string { return \"hi\" }\n"

	rh1, sh1, err := ComputeHashes(resp, source)
	require.NoError(t, err)
	rh2, sh2, err := ComputeHashes(resp, source)
	require.NoError(t, err)

	assert.Equal(t, rh1, rh2)
	assert.Equal(t, sh1, sh2)
	assert.Len(t, rh1, 64)
	assert.Len(t, sh1, 64)

	expectedSrc := sha256.Sum256([]byte(source))
	assert.Equal(t, hex.EncodeToString(expectedSrc[:]), sh1)
}

func TestParseQEvalReport(t *testing.T) {
	reportHash := strings.Repeat("a", 64)
	sourceHash := strings.Repeat("b", 64)

	t.Run("found report", func(t *testing.T) {
		raw := `(struct{("` + reportHash + `" string),("` + sourceHash + `" string),("0.1.0" string),("HIGH" string),("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5" std.Address),(12345 int64)} gno.land/r/yourorg/report_registry.Report)`
		got, err := parseQEvalReport(raw)
		require.NoError(t, err)
		assert.True(t, got.Found)
		assert.Equal(t, reportHash, got.ReportHash)
		assert.Equal(t, sourceHash, got.SourceHash)
		assert.Equal(t, "0.1.0", got.AnalyzerVersion)
		assert.Equal(t, "HIGH", got.RiskClassification)
		assert.Equal(t, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5", got.Publisher)
		assert.Equal(t, int64(12345), got.PublishedAt)
	})

	t.Run("empty zero-value struct not found", func(t *testing.T) {
		raw := `(struct{( string),( string),( string),( string),( std.Address),(0 int64)} gno.land/r/yourorg/report_registry.Report)`
		got, err := parseQEvalReport(raw)
		require.NoError(t, err)
		assert.False(t, got.Found)
		assert.Empty(t, got.ReportHash)
		assert.Zero(t, got.PublishedAt)
	})

	t.Run("empty quoted struct not found", func(t *testing.T) {
		raw := `(struct{("" string),("" string),("" string),("" string),("" std.Address),(0 int64)} gno.land/r/yourorg/report_registry.Report)`
		got, err := parseQEvalReport(raw)
		require.NoError(t, err)
		assert.False(t, got.Found)
	})

	t.Run("malformed response returns error", func(t *testing.T) {
		_, err := parseQEvalReport("(undefined)")
		require.Error(t, err)
	})
}

func TestVerifyRejectsNonHexReportHash(t *testing.T) {
	called := false
	c := NewClient("testnet", "https://rpc.testnet.gno.land/", "gno.land/r/yourorg/report_registry", "", 5*time.Second)
	c.rpcClient = &mockRPCClient{
		abciQueryFn: func(ctx context.Context, path string, data []byte) (*ctypes.ResultABCIQuery, error) {
			called = true
			return &ctypes.ResultABCIQuery{
				Response: abci.ResponseQuery{},
			}, nil
		},
	}

	invalidInputs := []string{
		"",
		"abc123",
		strings.Repeat("g", 64),
		strings.Repeat("a", 63),
		strings.Repeat("a", 65),
		`"); panic("pwn") //` + strings.Repeat("a", 44),
		strings.Repeat("a", 63) + " ",
	}

	for _, input := range invalidInputs {
		_, err := c.Verify(context.Background(), input)
		require.Error(t, err, "expected error for invalid reportHash %q", input)
		assert.False(t, called, "RPC should not be called for invalid reportHash %q", input)
	}

	// Verify a valid 64-char hex hash does invoke QEval and parses the response.
	validHash := strings.Repeat("0123456789abcdef", 4)
	c.rpcClient = &mockRPCClient{
		abciQueryFn: func(ctx context.Context, path string, data []byte) (*ctypes.ResultABCIQuery, error) {
			called = true
			assert.Equal(t, "vm/qeval", path)
			assert.Equal(t, `gno.land/r/yourorg/report_registry.GetReport("`+validHash+`")`, string(data))
			return &ctypes.ResultABCIQuery{
				Response: abci.ResponseQuery{
					ResponseBase: abci.ResponseBase{
						Data: []byte(`(struct{("` + validHash + `" string),("` + strings.Repeat("f", 64) + `" string),("0.1.0" string),("MEDIUM" string),("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5" std.Address),(99 int64)} gno.land/r/yourorg/report_registry.Report)`),
					},
				},
			}, nil
		},
	}

	res, err := c.Verify(context.Background(), validHash)
	require.NoError(t, err)
	assert.True(t, called)
	assert.True(t, res.Found)
	assert.Equal(t, validHash, res.ReportHash)
	assert.Equal(t, int64(99), res.PublishedAt)
}

func TestExplorerURLAndHealth(t *testing.T) {
	txHash := "deadbeef"

	mainnetClient := NewClient("mainnet", "https://rpc.gno.land/", "gno.land/r/org/reg", "", 5*time.Second)
	assert.Equal(t, "mainnet", mainnetClient.Network())
	assert.Equal(t, "https://gnoscan.io/tx/deadbeef", mainnetClient.ExplorerURL(txHash))

	testnetClient := NewClient("testnet", "https://rpc.testnet.gno.land/", "gno.land/r/org/reg", "", 5*time.Second)
	assert.Equal(t, "testnet", testnetClient.Network())
	assert.Equal(t, "https://gnoscan.io/tx/deadbeef?chainId=testnet", testnetClient.ExplorerURL(txHash))

	testnetClient.rpcClient = &mockRPCClient{
		statusFn: func(ctx context.Context, heightGte *int64) (*ctypes.ResultStatus, error) {
			return &ctypes.ResultStatus{}, nil
		},
	}
	assert.Equal(t, "connected", testnetClient.Health(context.Background()))

	testnetClient.rpcClient = &mockRPCClient{
		statusFn: func(ctx context.Context, heightGte *int64) (*ctypes.ResultStatus, error) {
			return nil, context.DeadlineExceeded
		},
	}
	assert.Equal(t, "unreachable", testnetClient.Health(context.Background()))
}
