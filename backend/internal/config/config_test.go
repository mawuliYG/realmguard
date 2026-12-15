package config

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestAPIBindHostAndListenAddress(t *testing.T) {
	for _, tc := range []struct {
		name, host, address string
	}{
		{name: "default wildcard", address: ":8080"},
		{name: "IPv4 loopback", host: "127.0.0.1", address: "127.0.0.1:8080"},
		{name: "IPv6 loopback", host: "::1", address: "[::1]:8080"},
		{name: "explicit wildcard", host: "0.0.0.0", address: "0.0.0.0:8080"},
		{name: "localhost", host: "localhost", address: "localhost:8080"},
		{name: "URL", host: "http://127.0.0.1"},
		{name: "host with port", host: "127.0.0.1:8080"},
		{name: "bracketed IPv6", host: "[::1]"},
		{name: "scoped IPv6", host: "fe80::1%eth0"},
		{name: "invalid IP", host: "127.0.0.999"},
		{name: "whitespace", host: " 127.0.0.1"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg := Config{
				MockAI: true, GnoNetwork: "testnet", Port: "8080", APIBindHost: tc.host,
				MaxSourceBytes: 1, MaxSourceLines: 1, CacheSize: 1, CacheTTL: time.Minute,
			}
			if tc.address == "" {
				require.ErrorContains(t, cfg.Validate(), "API_BIND_HOST")
				return
			}
			require.NoError(t, cfg.Validate())
			require.Equal(t, tc.address, cfg.ListenAddress())
		})
	}
}

func TestLocalRegistrySigningRequiresLoopback(t *testing.T) {
	cfg := Config{
		MockAI: true, GnoNetwork: "testnet", GnoChainEnvironment: "local", EnableRegistry: true,
		GnoDeployerMnemonic: "synthetic signer fixture", RegistryPublishToken: "synthetic operator fixture",
		MaxSourceBytes: 1, MaxSourceLines: 1, CacheSize: 1, CacheTTL: time.Minute,
	}
	for _, host := range []string{"", "0.0.0.0", "::", "localhost", "192.0.2.1"} {
		cfg.APIBindHost = host
		require.ErrorContains(t, cfg.Validate(), "local registry signing requires")
	}
	for _, host := range []string{"127.0.0.1", "::1"} {
		cfg.APIBindHost = host
		require.NoError(t, cfg.Validate())
	}
	cfg.APIBindHost = ""
	cfg.RegistryPublishToken = ""
	require.NoError(t, cfg.Validate(), "read-only local registry retains the existing bind default")
	cfg.RegistryPublishToken = "synthetic operator fixture"
	cfg.GnoChainEnvironment = "testnet"
	require.NoError(t, cfg.Validate(), "existing deployment bind default remains supported")
}

func TestLoadReadsAPIBindHost(t *testing.T) {
	t.Setenv("MOCK_AI", "true")
	t.Setenv("GNO_NETWORK", "testnet")
	t.Setenv("ENABLE_REGISTRY", "false")
	t.Setenv("PORT", "9090")
	t.Setenv("API_BIND_HOST", "127.0.0.1")

	cfg, err := Load()
	require.NoError(t, err)
	require.Equal(t, "127.0.0.1:9090", cfg.ListenAddress())
}
