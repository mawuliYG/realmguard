package registry

import (
	"context"
	"fmt"
	"strings"
	"time"

	rpcclient "github.com/gnolang/gno/tm2/pkg/bft/rpc/client"
)

const (
	defaultRPCTimeout    = 15 * time.Second
	maxHealthCheckWindow = 3 * time.Second
)

// Client wraps Gno RPC and realm contract interactions for the RealmGuard report registry.
type Client struct {
	network   string
	rpcURL    string
	realmPath string
	mnemonic  string
	timeout   time.Duration

	// rpcClient can be injected in tests; when nil, an HTTP RPC client is created from rpcURL.
	rpcClient rpcclient.Client
}

// NewClient creates a new Gno registry client configured for the given network and realm.
func NewClient(network, rpcURL, realmPath, mnemonic string, timeout time.Duration) *Client {
	if timeout <= 0 {
		timeout = defaultRPCTimeout
	}
	return &Client{
		network:   strings.ToLower(strings.TrimSpace(network)),
		rpcURL:    strings.TrimSpace(rpcURL),
		realmPath: strings.TrimSpace(realmPath),
		mnemonic:  strings.TrimSpace(mnemonic),
		timeout:   timeout,
	}
}

// Network returns the configured Gno network ("testnet" or "mainnet").
func (c *Client) Network() string {
	return c.network
}

// ExplorerURL returns the Gnoscan transaction explorer URL for the configured network.
func (c *Client) ExplorerURL(txHash string) string {
	hash := strings.TrimSpace(txHash)
	if c.network == "mainnet" {
		return "https://gnoscan.io/tx/" + hash
	}
	return "https://gnoscan.io/tx/" + hash + "?chainId=testnet"
}

// Health performs a lightweight RPC Status check with a short timeout and returns "connected" or "unreachable".
func (c *Client) Health(ctx context.Context) string {
	if ctx == nil {
		ctx = context.Background()
	}

	checkTimeout := maxHealthCheckWindow
	if c.timeout > 0 && c.timeout < checkTimeout {
		checkTimeout = c.timeout
	}

	hCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	defer cancel()

	rpcClient, err := c.getRPCClient(checkTimeout)
	if err != nil {
		return "unreachable"
	}

	if _, err := rpcClient.Status(hCtx, nil); err != nil {
		return "unreachable"
	}
	return "connected"
}

// getRPCClient returns the injected RPC client or constructs an HTTP RPC client with the given request timeout.
func (c *Client) getRPCClient(timeout time.Duration) (rpcclient.Client, error) {
	if c.rpcClient != nil {
		return c.rpcClient, nil
	}
	if c.rpcURL == "" {
		return nil, fmt.Errorf("gno rpc url is not configured")
	}
	return rpcclient.NewHTTPClient(c.rpcURL, rpcclient.WithRequestTimeout(timeout))
}

// effectiveTimeout returns the smaller of c.timeout and any remaining deadline on ctx.
func (c *Client) effectiveTimeout(ctx context.Context) time.Duration {
	t := c.timeout
	if t <= 0 {
		t = defaultRPCTimeout
	}
	if deadline, ok := ctx.Deadline(); ok {
		if remaining := time.Until(deadline); remaining > 0 && remaining < t {
			t = remaining
		}
	}
	return t
}
