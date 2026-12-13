package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/middleware"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/ai"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

func setupAnalyzeRouter(maxBytes, maxLines int, aiClient Explainer) (*gin.Engine, *cache.Cache) {
	gin.SetMode(gin.TestMode)
	c := cache.New(10, time.Minute)
	h := NewAnalyzeHandler(c, aiClient, maxBytes, maxLines)

	r := gin.New()
	r.Use(middleware.BodySizeLimit(int64(maxBytes) + 64*1024))
	r.POST("/api/analyze", h.Post)
	return r, c
}

func readSampleFile(t *testing.T, name string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "..", "samples", name))
	require.NoError(t, err)
	return string(b)
}

func TestAnalyzeHandler_MissingSourceCode(t *testing.T) {
	r, _ := setupAnalyzeRouter(102400, 5000, ai.NewClient("", "", time.Second, true))

	body := `{"filename":"vault.gno"}`
	req := httptest.NewRequest(http.MethodPost, "/api/analyze", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	var errResp models.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
	assert.Equal(t, http.StatusBadRequest, errResp.Code)
}

func TestAnalyzeHandler_OversizedSource(t *testing.T) {
	r, _ := setupAnalyzeRouter(50, 5000, ai.NewClient("", "", time.Second, true))

	payload, err := json.Marshal(models.AnalyzeRequest{
		Filename:   "big.gno",
		SourceCode: "package big\n" + strings.Repeat("var x int\n", 10),
	})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/analyze", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusRequestEntityTooLarge, w.Code)
	var errResp models.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
	assert.Equal(t, http.StatusRequestEntityTooLarge, errResp.Code)
}

func TestAnalyzeHandler_MalformedSource(t *testing.T) {
	r, _ := setupAnalyzeRouter(102400, 5000, ai.NewClient("", "", time.Second, true))
	malformed := readSampleFile(t, "malformed.gno")

	payload, err := json.Marshal(models.AnalyzeRequest{
		Filename:   "malformed.gno",
		SourceCode: malformed,
	})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/analyze", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnprocessableEntity, w.Code)
	var errResp models.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
	assert.Equal(t, http.StatusUnprocessableEntity, errResp.Code)
	assert.Contains(t, errResp.Error, "line")
}

func TestAnalyzeHandler_ValidVaultSampleWithMockAI(t *testing.T) {
	r, c := setupAnalyzeRouter(102400, 5000, ai.NewClient("", "", time.Second, true))
	vault := readSampleFile(t, "vault.gno")

	payload, err := json.Marshal(models.AnalyzeRequest{
		Filename:   "vault.gno",
		SourceCode: vault,
	})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/analyze", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	require.Equal(t, http.StatusOK, w.Code)

	var resp models.AnalyzeResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.NotEmpty(t, resp.ID)
	assert.Equal(t, "HIGH", resp.RiskLevel)
	assert.Equal(t, models.DisclaimerText, resp.Disclaimer)
	assert.True(t, resp.Metadata.AIUsed)
	assert.Equal(t, models.AnalyzerVersion, resp.Metadata.AnalyzerVersion)
	require.NotEmpty(t, resp.Findings)

	foundRG001 := false
	for _, f := range resp.Findings {
		if strings.HasPrefix(f.ID, "RG-001") && f.Function == "SetOwner" {
			foundRG001 = true
			assert.Equal(t, "High", f.Severity)
			assert.Equal(t, 14, f.Line)
			assert.Equal(t, "vault.gno", f.File)
		}
	}
	assert.True(t, foundRG001, "expected RG-001 finding for SetOwner")

	// Verify SetOwner is marked sensitive in FunctionInfo and cached by analysis ID.
	foundSensitive := false
	for _, fn := range resp.Functions {
		if fn.Name == "SetOwner" {
			foundSensitive = fn.Sensitive
		}
	}
	assert.True(t, foundSensitive)

	entry, ok := c.Get(resp.ID)
	require.True(t, ok)
	assert.Equal(t, vault, entry.SourceCode)
}

type failingExplainer struct{}

func (failingExplainer) Explain(ctx context.Context, source, filename string, parsed *parser.ParsedContract, findings []models.Finding) (*ai.AIResult, error) {
	return nil, errors.New("simulated AI timeout")
}

func TestAnalyzeHandler_AIFailureFallsBackToStatic(t *testing.T) {
	r, _ := setupAnalyzeRouter(102400, 5000, failingExplainer{})
	vault := readSampleFile(t, "vault.gno")

	payload, err := json.Marshal(models.AnalyzeRequest{
		Filename:   "vault.gno",
		SourceCode: vault,
	})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/analyze", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	require.Equal(t, http.StatusOK, w.Code)
	var resp models.AnalyzeResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.False(t, resp.Metadata.AIUsed)
	assert.Contains(t, resp.Summary, "Static analysis completed for vault.gno")
	assert.NotEmpty(t, resp.Findings)
}

type echoingExplainer struct{}

func (echoingExplainer) Explain(ctx context.Context, source, filename string, parsed *parser.ParsedContract, findings []models.Finding) (*ai.AIResult, error) {
	return &ai.AIResult{
		Summary: "Echo plus new AI insight.",
		Findings: []models.Finding{
			{
				ID:             findings[0].ID,
				Title:          findings[0].Title,
				Severity:       findings[0].Severity,
				Source:         "both",
				File:           filename,
				Line:           findings[0].Line,
				Function:       findings[0].Function,
				Evidence:       findings[0].Evidence,
				Explanation:    findings[0].Explanation,
				Recommendation: findings[0].Recommendation,
				Confidence:     findings[0].Confidence,
			},
			{
				ID:             "ai-1",
				Title:          "Single Owner Centralization",
				Severity:       "Informational",
				Source:         "ai",
				File:           filename,
				Line:           14,
				Function:       "SetOwner",
				Evidence:       "owner = newOwner",
				Explanation:    "Owner rotation happens immediately without a two-step transfer.",
				Recommendation: "Consider two-step ownership transfer.",
				Confidence:     "Medium",
			},
		},
	}, nil
}

func TestAnalyzeHandler_MergesDuplicateAIFindings(t *testing.T) {
	r, _ := setupAnalyzeRouter(102400, 5000, echoingExplainer{})
	vault := readSampleFile(t, "vault.gno")

	payload, err := json.Marshal(models.AnalyzeRequest{
		Filename:   "vault.gno",
		SourceCode: vault,
	})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/analyze", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	require.Equal(t, http.StatusOK, w.Code)
	var resp models.AnalyzeResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.True(t, resp.Metadata.AIUsed)

	// Static finds 2 RG-001 findings + 1 distinct AI finding = 3 total (no duplicate RG-001-f1).
	require.Len(t, resp.Findings, 3)
	ids := make(map[string]int)
	for _, f := range resp.Findings {
		ids[f.ID]++
	}
	assert.Equal(t, 1, ids["RG-001-f1"])
	assert.Equal(t, 1, ids["RG-001-f2"])
	assert.Equal(t, 1, ids["ai-1"])
	assert.Equal(t, "both", resp.Findings[0].Source)
}
