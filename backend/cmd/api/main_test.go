package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/config"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/ai"
	"github.com/yourorg/realmguard/backend/internal/services/registry"
)

const fixtureToken = "synthetic-test-token-value-only-1234"

func testRequest(router http.Handler, method, path, body, auth string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "http://localhost:5173")
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	return w
}

func TestCapabilitiesAndAnalysisInstance(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{
		MockAI: true, EnableRegistry: true, RegistryPublishToken: fixtureToken,
		GnoNetwork: "testnet", GnoChainEnvironment: "local",
		GnoRealmPath: "gno.land/r/dev/report_registry", GnoDeployerMnemonic: "synthetic-mnemonic-sentinel",
		GeminiAPIKey: "synthetic-provider-sentinel", GnoTestnetRPCURL: "synthetic-rpc-sentinel",
		AllowedOrigins: []string{"http://localhost:5173"},
		MaxSourceBytes: 102400, MaxSourceLines: 5000,
	}
	store := cache.New(10, time.Minute)
	router := setupRouter(cfg, store, ai.NewClient("", "", time.Second, true), nil)
	w := testRequest(router, http.MethodGet, "/api/capabilities", "", "")
	require.Equal(t, 200, w.Code)
	require.Equal(t, "no-store", w.Header().Get("Cache-Control"))
	var caps models.CapabilitiesResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &caps))
	require.NotEmpty(t, caps.InstanceID)
	require.JSONEq(t, `{"instanceId":"`+caps.InstanceID+`","aiMode":"mock","registry":{"enabled":true,"publishEnabled":true,"environment":"local","realmPath":"gno.land/r/dev/report_registry"}}`, w.Body.String())

	w = testRequest(router, http.MethodPost, "/api/analyze", `{"filename":"counter.gno","sourceCode":"package counter\nfunc Read() int { return 1 }"}`, "")
	require.Equal(t, 200, w.Code, w.Body.String())
	require.Equal(t, caps.InstanceID, w.Header().Get(models.BackendInstanceHeader))
	require.Contains(t, strings.ToLower(w.Header().Get("Access-Control-Expose-Headers")), strings.ToLower(models.BackendInstanceHeader))
	var report models.AnalyzeResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &report))
	require.Equal(t, models.DisclaimerText, report.Disclaimer)
	require.Len(t, report.Functions, 1)
	_, cached := store.Get(report.ID)
	require.True(t, cached)

	preflight := httptest.NewRequest(http.MethodOptions, "/api/registry/publish", nil)
	preflight.Header.Set("Origin", "http://localhost:5173")
	preflight.Header.Set("Access-Control-Request-Method", http.MethodPost)
	preflight.Header.Set("Access-Control-Request-Headers", "authorization, content-type")
	preflightResponse := httptest.NewRecorder()
	router.ServeHTTP(preflightResponse, preflight)
	require.Equal(t, http.StatusNoContent, preflightResponse.Code)
	require.Equal(t, "http://localhost:5173", preflightResponse.Header().Get("Access-Control-Allow-Origin"))
	require.Contains(t, strings.ToLower(preflightResponse.Header().Get("Access-Control-Allow-Headers")), "authorization")

	other := setupRouter(&config.Config{
		GnoNetwork: "testnet", GnoTestnetRPCURL: "https://rpc.testnet.example",
		GnoRealmPath: "https://synthetic-sensitive-realm-value.example/path",
	}, nil, nil, nil)
	w = testRequest(other, http.MethodGet, "/api/capabilities", "", "")
	require.Equal(t, 200, w.Code)
	var otherCaps models.CapabilitiesResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &otherCaps))
	require.NotEmpty(t, otherCaps.InstanceID)
	require.NotEqual(t, caps.InstanceID, otherCaps.InstanceID)
	require.JSONEq(t, `{"instanceId":"`+otherCaps.InstanceID+`","aiMode":"gemini","registry":{"enabled":false,"publishEnabled":false,"environment":"unknown","realmPath":""}}`, w.Body.String())
}

func TestPublishRouterAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, tc := range []struct {
		name, token, auth string
		enabled           bool
		status            int
	}{
		{name: "registry disabled", status: 404},
		{name: "no policy", enabled: true, status: 403},
		{name: "invalid policy", enabled: true, token: "too-short", status: 403},
		{name: "no credentials", enabled: true, token: fixtureToken, status: 401},
		{name: "wrong credentials", enabled: true, token: fixtureToken, auth: "Bearer synthetic-incorrect", status: 401},
		{name: "wrong scheme", enabled: true, token: fixtureToken, auth: "Basic " + fixtureToken, status: 401},
		{name: "authorized invalid input", enabled: true, token: fixtureToken, auth: "Bearer " + fixtureToken, status: 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Only Verify's hash validation is reached. The registry client has no RPC URL.
			client := registry.NewClient("testnet", "", "", "", time.Second)
			router := setupRouter(&config.Config{EnableRegistry: tc.enabled, RegistryPublishToken: tc.token},
				nil, nil, client)
			w := testRequest(router, http.MethodPost, "/api/registry/publish", "{}", tc.auth)
			require.Equal(t, tc.status, w.Code)
			require.NotContains(t, w.Body.String(), fixtureToken)
			require.NotContains(t, w.Body.String(), "synthetic-incorrect")
			if tc.status == 401 {
				require.Contains(t, w.Header().Get("WWW-Authenticate"), "Bearer")
			}
			verify := testRequest(router, http.MethodGet, "/api/registry/verify/invalid", "", "")
			if tc.enabled {
				require.Equal(t, 400, verify.Code)
			} else {
				require.Equal(t, 404, verify.Code)
			}
		})
	}
}
