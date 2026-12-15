package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/models"
)

type healthStub string

func (s healthStub) Health(context.Context) string { return string(s) }

func TestHealthReportsDownstreamStatusWithoutChangingContract(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/api/health", NewHealthHandler(nil, healthStub("connected")).Get)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/health", nil))
	require.Equal(t, http.StatusOK, w.Code)
	require.JSONEq(t, `{"status":"ok","version":"`+models.AnalyzerVersion+`","gnoRpc":"unreachable","gemini":"connected"}`, w.Body.String())
}
