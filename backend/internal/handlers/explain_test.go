package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/ai"
)

func setupExplainRouter(c *cache.Cache, aiClient Answerer) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := NewExplainHandler(c, aiClient)
	r := gin.New()
	r.POST("/api/explain", h.Post)
	return r
}

func TestExplainHandler_UnknownAnalysisID(t *testing.T) {
	c := cache.New(10, time.Minute)
	r := setupExplainRouter(c, ai.NewClient("", "", time.Second, true))

	payload := `{"analysisId":"missing-id","question":"Is SetOwner safe?"}`
	req := httptest.NewRequest(http.MethodPost, "/api/explain", bytes.NewBufferString(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
	var errResp models.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
	assert.Equal(t, http.StatusNotFound, errResp.Code)
}

func TestExplainHandler_ValidIDWithMockAI(t *testing.T) {
	c := cache.New(10, time.Minute)
	c.Put("known-id", cache.Entry{
		SourceCode: "package vault\nvar owner string\nfunc SetOwner(s string) { owner = s }\n",
		Response: models.AnalyzeResponse{
			ID: "known-id",
			Findings: []models.Finding{
				{ID: "RG-001-f1", Title: "Missing Caller Check", Function: "SetOwner", Line: 3},
			},
		},
	})

	r := setupExplainRouter(c, ai.NewClient("", "", time.Second, true))

	payload := `{"analysisId":"known-id","question":"Why is SetOwner flagged?"}`
	req := httptest.NewRequest(http.MethodPost, "/api/explain", bytes.NewBufferString(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	require.Equal(t, http.StatusOK, w.Code)
	var resp models.ExplainResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	assert.NotEmpty(t, resp.Answer)
}

type failingAnswerer struct{}

func (failingAnswerer) Answer(ctx context.Context, source string, findings []models.Finding, question string) (string, error) {
	return "", errors.New("ai unavailable")
}

func TestExplainHandler_AIUnavailableReturns502(t *testing.T) {
	c := cache.New(10, time.Minute)
	c.Put("known-id", cache.Entry{SourceCode: "package demo"})
	r := setupExplainRouter(c, failingAnswerer{})

	payload := `{"analysisId":"known-id","question":"Explain this"}`
	req := httptest.NewRequest(http.MethodPost, "/api/explain", bytes.NewBufferString(payload))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadGateway, w.Code)
	var errResp models.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &errResp))
	assert.Equal(t, http.StatusBadGateway, errResp.Code)
}

func TestExplainHandler_ExpiredAnalysisID(t *testing.T) {
	c := cache.New(10, 20*time.Millisecond)
	c.Put("expiring-id", cache.Entry{SourceCode: "package demo"})
	_, exists := c.Get("expiring-id")
	require.True(t, exists)
	require.Eventually(t, func() bool {
		_, found := c.Get("expiring-id")
		return !found
	}, time.Second, 5*time.Millisecond)

	r := setupExplainRouter(c, ai.NewClient("", "", time.Second, true))
	req := httptest.NewRequest(http.MethodPost, "/api/explain", bytes.NewBufferString(`{"analysisId":"expiring-id","question":"Explain this"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusNotFound, w.Code)
	require.JSONEq(t, `{"error":"analysis not found or expired","code":404}`, w.Body.String())
}

func TestExplainHandler_BlankQuestion(t *testing.T) {
	r := setupExplainRouter(nil, nil)
	req := httptest.NewRequest(http.MethodPost, "/api/explain", bytes.NewBufferString(`{"analysisId":"id","question":" "}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	require.Equal(t, http.StatusBadRequest, w.Code)
	require.JSONEq(t, `{"error":"analysisId and question must not be empty","code":400}`, w.Body.String())
}
