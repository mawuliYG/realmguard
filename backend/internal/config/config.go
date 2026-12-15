package config

import (
	"fmt"
	"net"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds runtime configuration loaded from environment variables.
type Config struct {
	GeminiAPIKey string
	GeminiModel  string
	MockAI       bool

	GnoNetwork           string
	GnoChainEnvironment  string
	GnoMainnetRPCURL     string
	GnoTestnetRPCURL     string
	GnoRealmPath         string
	GnoDeployerMnemonic  string
	EnableRegistry       bool
	RegistryPublishToken string

	APIBindHost    string
	Port           string
	AllowedOrigins []string

	MaxSourceBytes     int
	MaxSourceLines     int
	AITimeout          time.Duration
	RPCTimeout         time.Duration
	RateLimitPerMinute int

	CacheSize int
	CacheTTL  time.Duration
}

// Load reads configuration from environment variables with spec defaults and validates required fields.
func Load() (*Config, error) {
	cfg := &Config{
		GeminiAPIKey:         strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		GeminiModel:          getEnvOrDefault("GEMINI_MODEL", "gemini-3.5-flash-lite"),
		MockAI:               getEnvBool("MOCK_AI", false),
		GnoNetwork:           strings.ToLower(getEnvOrDefault("GNO_NETWORK", "testnet")),
		GnoChainEnvironment:  strings.ToLower(getEnvOrDefault("GNO_CHAIN_ENVIRONMENT", "unknown")),
		GnoMainnetRPCURL:     getEnvOrDefault("GNO_MAINNET_RPC_URL", "https://rpc.gno.land/"),
		GnoTestnetRPCURL:     getEnvOrDefault("GNO_TESTNET_RPC_URL", "https://rpc.testnet.gno.land/"),
		GnoRealmPath:         getEnvOrDefault("GNO_REALM_PATH", "gno.land/r/yourorg/report_registry"),
		GnoDeployerMnemonic:  strings.TrimSpace(os.Getenv("GNO_DEPLOYER_MNEMONIC")),
		EnableRegistry:       getEnvBool("ENABLE_REGISTRY", false),
		RegistryPublishToken: os.Getenv("REGISTRY_PUBLISH_TOKEN"),
		APIBindHost:          os.Getenv("API_BIND_HOST"),
		Port:                 getEnvOrDefault("PORT", "8080"),
		AllowedOrigins:       splitCSV(getEnvOrDefault("ALLOWED_ORIGINS", "http://localhost:5173,https://realmguard.vercel.app")),
		MaxSourceBytes:       getEnvInt("MAX_SOURCE_BYTES", 102400),
		MaxSourceLines:       getEnvInt("MAX_SOURCE_LINES", 5000),
		AITimeout:            time.Duration(getEnvInt("AI_TIMEOUT_SECONDS", 15)) * time.Second,
		RPCTimeout:           time.Duration(getEnvInt("RPC_TIMEOUT_SECONDS", 15)) * time.Second,
		RateLimitPerMinute:   getEnvInt("RATE_LIMIT_PER_MINUTE", 10),
		CacheSize:            getEnvInt("CACHE_SIZE", 100),
		CacheTTL:             time.Duration(getEnvInt("CACHE_TTL_MINUTES", 30)) * time.Minute,
	}

	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

// Validate checks required environment variables and allowed values.
func (c *Config) Validate() error {
	bindIP, _ := netip.ParseAddr(c.APIBindHost)
	if c.APIBindHost != "" && c.APIBindHost != "localhost" && (!bindIP.IsValid() || bindIP.Zone() != "") {
		return fmt.Errorf("API_BIND_HOST must be empty, localhost, or an unbracketed IP address without a port or zone")
	}
	if c.GnoChainEnvironment == "local" && c.EnableRegistry &&
		c.GnoDeployerMnemonic != "" && c.RegistryPublishToken != "" && !bindIP.IsLoopback() {
		return fmt.Errorf("local registry signing requires API_BIND_HOST to be a loopback IP address")
	}
	if !c.MockAI && c.GeminiAPIKey == "" {
		return fmt.Errorf("GEMINI_API_KEY is required when MOCK_AI is false")
	}
	if c.GnoNetwork != "testnet" && c.GnoNetwork != "mainnet" {
		return fmt.Errorf("GNO_NETWORK must be 'testnet' or 'mainnet', got %q", c.GnoNetwork)
	}
	if c.MaxSourceBytes <= 0 || c.MaxSourceLines <= 0 {
		return fmt.Errorf("MAX_SOURCE_BYTES and MAX_SOURCE_LINES must be positive")
	}
	if c.CacheSize <= 0 || c.CacheTTL <= 0 {
		return fmt.Errorf("CACHE_SIZE and CACHE_TTL_MINUTES must be positive")
	}
	return nil
}

// ListenAddress joins the configured host and port for an HTTP listener.
func (c *Config) ListenAddress() string {
	return net.JoinHostPort(c.APIBindHost, c.Port)
}

// ActiveRPCURL returns the RPC URL matching the configured GNO_NETWORK.
func (c *Config) ActiveRPCURL() string {
	if c.GnoNetwork == "mainnet" {
		return c.GnoMainnetRPCURL
	}
	return c.GnoTestnetRPCURL
}

func getEnvOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return fallback
	}
	return n
}

func getEnvBool(key string, fallback bool) bool {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return fallback
	}
	return b
}

func splitCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
