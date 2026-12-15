package handlers

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/middleware"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/registry"
)

type registryStub struct {
	publish func(report, source, version, risk string) (string, error)
	verify  func(hash string) (*models.VerifyResponse, error)
}

func (s registryStub) Publish(_ context.Context, report, source, version, risk string) (string, error) {
	return s.publish(report, source, version, risk)
}

func (s registryStub) Verify(_ context.Context, hash string) (*models.VerifyResponse, error) {
	return s.verify(hash)
}

func (registryStub) Network() string              { return "testnet" }
func (registryStub) ExplorerURL(tx string) string { return "https://example.invalid/" + tx }

func TestRegistryPublishGuardAndHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const token = "synthetic-publisher-test-token-1234"
	entry := cache.Entry{SourceCode: "package demo", Response: models.AnalyzeResponse{
		ID: "id", RiskLevel: "INFO", Metadata: models.Metadata{AnalyzerVersion: "1"},
	}}
	cached := cache.New(5, time.Minute)
	cached.Put("id", entry)
	reportHash, sourceHash, err := registry.ComputeHashes(entry.Response, entry.SourceCode)
	require.NoError(t, err)

	for _, tc := range []struct {
		name, policy, body string
		headers            []string
		status             int
		calls              int
		rpcFailure         bool
	}{
		{name: "disabled", body: `{"analysisId":"id"}`, status: 403},
		{name: "unauthorized", policy: token, body: `{"analysisId":"id"}`, status: 401},
		{name: "duplicate authorization headers", policy: token, body: `{"analysisId":"id"}`, headers: []string{"Bearer " + token, "Bearer wrong"}, status: 401},
		{name: "malformed", policy: token, body: "{", headers: []string{"Bearer " + token}, status: 400},
		{name: "missing analysis", policy: token, body: `{"analysisId":"missing"}`, headers: []string{"Bearer " + token}, status: 404},
		{name: "publish", policy: token, body: `{"analysisId":"id"}`, headers: []string{"Bearer " + token}, status: 200, calls: 1},
		{name: "publish error", policy: token, body: `{"analysisId":"id"}`, headers: []string{"Bearer " + token}, status: 502, calls: 1, rpcFailure: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			service := registryStub{publish: func(report, source, version, risk string) (string, error) {
				calls++
				require.Equal(t, reportHash, report)
				require.Equal(t, sourceHash, source)
				require.Equal(t, "1", version)
				require.Equal(t, "INFO", risk)
				if tc.rpcFailure {
					return "", errors.New("synthetic upstream diagnostic")
				}
				return "test-tx", nil
			}}
			r := gin.New()
			guard, _ := middleware.RegistryPublishAuthorization(tc.policy)
			handler := NewRegistryHandler(cached, service)
			r.POST("/publish", guard, handler.Publish)
			req := httptest.NewRequest(http.MethodPost, "/publish", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			for _, header := range tc.headers {
				req.Header.Add("Authorization", header)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			require.Equal(t, tc.status, w.Code)
			require.Equal(t, tc.calls, calls)
			require.NotContains(t, w.Body.String(), token)
			require.NotContains(t, w.Body.String(), "synthetic upstream diagnostic")
			if tc.status == 200 {
				require.JSONEq(t, `{"txHash":"test-tx","reportHash":"`+reportHash+`","sourceHash":"`+sourceHash+`","network":"testnet","explorerUrl":"https://example.invalid/test-tx"}`, w.Body.String())
			}
		})
	}
}

func TestRegistryVerifyResponses(t *testing.T) {
	gin.SetMode(gin.TestMode)
	hash := strings.Repeat("a", 64)
	for _, tc := range []struct {
		name, path string
		result     *models.VerifyResponse
		err        error
		status     int
		want       string
	}{
		{name: "found", path: hash, result: &models.VerifyResponse{Found: true, ReportHash: hash, SourceHash: hash, AnalyzerVersion: "1", RiskClassification: "INFO", Publisher: "publisher", PublishedAt: 42}, status: 200,
			want: `{"found":true,"reportHash":"` + hash + `","sourceHash":"` + hash + `","analyzerVersion":"1","riskClassification":"INFO","publisher":"publisher","publishedAt":42}`},
		{name: "not found", path: hash, result: &models.VerifyResponse{}, status: 200,
			want: `{"found":false,"reportHash":"","sourceHash":"","analyzerVersion":"","riskClassification":"","publisher":"","publishedAt":0}`},
		{name: "malformed", path: "bad", err: errors.New("invalid reportHash: must be a 64-character hex string"), status: 400,
			want: `{"error":"invalid reportHash: must be a 64-character hex string","code":400}`},
		{name: "RPC error", path: hash, err: errors.New("synthetic upstream diagnostic"), status: 502,
			want: `{"error":"Registry unavailable","code":502}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler := NewRegistryHandler(nil, registryStub{verify: func(got string) (*models.VerifyResponse, error) {
				require.Equal(t, tc.path, got)
				return tc.result, tc.err
			}})
			r := gin.New()
			r.GET("/verify/:reportHash", handler.Verify)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/verify/"+tc.path, nil))
			require.Equal(t, tc.status, w.Code)
			require.JSONEq(t, tc.want, w.Body.String())
		})
	}
}
