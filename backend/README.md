# RealmGuard Backend

AI-powered Gno smart contract explainer and static security analysis HTTP service for the Gnome Tavern Hackathon (Gno.land).

> **Disclaimer:** RealmGuard provides AI-assisted code understanding and security review. This is not a formal audit and does not guarantee that the contract is safe or free of vulnerabilities. All findings require developer verification.

---

## Architecture

```text
+------------------+       HTTP/JSON       +-----------------------------------+
|  React Frontend  | <-------------------> |        RealmGuard Backend         |
+------------------+                       |          (Go + Gin API)           |
                                           +-----------------------------------+
                                             |         |          |          |
                                             v         v          v          v
                                        +--------+ +--------+ +--------+ +--------+
                                        | Parser | | Static | | Gemini | |  Gno   |
                                        | (gno   | | Rules  | |  API   | |  RPC   |
                                        |  AST)  | | RG-001 | |        | | Client |
                                        +--------+ | ..006  | +--------+ +--------+
                                                   +--------+                 |
                                                                              v
                                                                   +--------------------+
                                                                   |  Registry Realm    |
                                                                   | (report_registry)  |
                                                                   +--------------------+
```

- **No execution:** Submitted Gno source code is parsed with `gnolang/gno`'s AST tooling (`gnovm/pkg/parser` + `gnovm/pkg/gnolang`) and never executed.
- **In-memory cache:** Analysis artifacts are cached temporarily in an expirable LRU cache (`golang-lru/v2/expirable`) keyed by UUIDv4 `analysisId`.

---

## API Reference

The integrated behavior below is recorded in local implementation commit `c5cbad514bc19572581a2fba78680a1d78246b14`. The live browser walkthrough used mock AI with registry routes disabled. Read-only local registry checks ran separately against the loaded realm. Authenticated publication and a follow-up Verify on the same record remain pending for this implementation.

Base path: `/api` (JSON only). Errors follow `{ "error": "...", "code": <status> }`.

### `GET /api/health`

Returns HTTP `200` with current downstream status when the handler runs. Shared middleware can still reject the request. In mock mode, Gemini health reports `connected` without a provider probe.

```json
{
  "status": "ok",
  "version": "0.1.0",
  "gnoRpc": "connected",
  "gemini": "connected"
}
```

### `GET /api/capabilities`

Read-only configuration snapshot. Returns HTTP `200` and `Cache-Control: no-store`. This endpoint does not contact Gemini or a chain. Example for a local registry with Publish authorization configured:

```json
{
  "instanceId": "550e8400-e29b-41d4-a716-446655440000",
  "aiMode": "mock",
  "registry": {
    "enabled": true,
    "publishEnabled": true,
    "environment": "local",
    "realmPath": "gno.land/r/dev/report_registry"
  }
}
```

- `instanceId` is an opaque, process-scoped UUID. Analyze sends the same ID in the CORS-exposed `X-RealmGuard-Instance-ID` response header. Store the submitted API origin and this ID alongside the analysis ID. If the origin changes, use the original backend or require reanalysis. If the instance changes, the report may still render locally but cache-dependent actions should ask for reanalysis. Expiry and LRU eviction can also produce `404` on the same instance.
- `aiMode` is `mock` or `gemini` from server configuration. It establishes neither provider health nor whether Gemini enriched a particular report.
- `registry.enabled` says whether the registry routes are registered. `registry.publishEnabled` additionally requires a valid configured bearer policy. It establishes neither caller authorization nor signer, RPC, realm, or funding readiness.
- `registry.environment` is the operator's declaration from `GNO_CHAIN_ENVIRONMENT`. It returns `local`, `testnet`, `mainnet`, or `unknown`. A public label must agree with `GNO_NETWORK`. Missing, unsupported, or mismatched declarations return `unknown`. No RPC URL or label establishes public-chain verification.
- `registry.realmPath` is the configured public realm path if it has the form `gno.land/r/<namespace>/<name>` with optional additional segments. Otherwise it is empty. The snapshot omits RPC addresses, credentials, and signing material.

The frontend can adopt capabilities and provenance without changes to existing Health, Analyze, Explain, Publish, or Verify JSON shapes. Keep Explain and Publish disabled for demo and seeded records. Read-only Verify uses the server-returned canonical report hash and can work independently of analysis history.

### `POST /api/analyze`

Parses, runs static rules (`RG-001`–`RG-006`), optionally enriches with Gemini AI, and caches the result.

**Request:**
```json
{
  "filename": "vault.gno",
  "sourceCode": "package vault\n..."
}
```

**Response (`200 OK`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "summary": "Static analysis completed for vault.gno. 2 findings require developer review.",
  "riskLevel": "HIGH",
  "functions": [
    {
      "name": "SetOwner",
      "sensitive": true,
      "line": 14,
      "description": "Exported function mutating owner"
    }
  ],
  "findings": [
    {
      "id": "RG-001-f1",
      "title": "Missing Caller Check",
      "severity": "High",
      "source": "static",
      "file": "vault.gno",
      "line": 14,
      "function": "SetOwner",
      "evidence": "func SetOwner(newOwner std.Address) {",
      "explanation": "Exported function SetOwner mutates state (owner) without calling std.PrevRealm or std.PreviousRealm to verify caller identity.",
      "recommendation": "Verify caller authorization via std.PrevRealm().Addr() before mutating state.",
      "confidence": "Medium"
    }
  ],
  "metadata": {
    "analyzerVersion": "0.1.0",
    "parserErrors": [],
    "aiUsed": false,
    "timestamp": "2026-12-12T15:00:00Z"
  },
  "disclaimer": "RealmGuard provides AI-assisted code understanding and security review. This is not a formal audit and does not guarantee that the contract is safe or free of vulnerabilities. All findings require developer verification."
}
```

**Error codes:** `400` (invalid/empty payload), `413` (exceeds `MAX_SOURCE_BYTES` or `MAX_SOURCE_LINES`), `422` (Gno syntax error with line info), `429` (rate limit exceeded).

### `POST /api/explain`

Answers follow-up questions about a cached analysis.

**Request:**
```json
{
  "analysisId": "550e8400-e29b-41d4-a716-446655440000",
  "question": "How should I fix SetOwner?"
}
```

**Response (`200 OK`):**
```json
{
  "answer": "Check std.PrevRealm().Addr() against the stored owner address and panic if unauthorized before updating owner."
}
```

**Error codes:** `400` (invalid JSON/missing fields), `404` (`analysis not found or expired`), `502` (`AI provider unavailable`).

### `POST /api/registry/publish` *(when `ENABLE_REGISTRY=true`)*

Canonicalizes the cached report JSON, hashes report + source (SHA-256), and submits `Publish` to the on-chain Gno registry realm.

The route requires `Authorization: Bearer <operator token>` before accessing the report cache or signer. Configure `REGISTRY_PUBLISH_TOKEN` with a high-entropy operator-only secret of at least 32 bearer-token characters. The backend compares hashed tokens in constant time and strips the accepted header before the Publish handler. The credential must not ship in a frontend bundle, URL, or browser persistent storage. For the local demo, restrict access to the controlled environment. For shared or public use, enable only operator-controlled access with TLS and an agreed signer and transaction-abuse policy. CORS and the shared rate limit do not authorize publication.

**Error codes:** `404` if the route is absent with `ENABLE_REGISTRY=false`. With registry enabled, absent or invalid token configuration returns `403` and missing, malformed, duplicate, or incorrect authorization returns `401` with a Bearer challenge. After authorization, malformed input returns `400`, a missing or expired analysis returns `404`, hashing failure returns `500`, and registry or signer failure returns `502`. Shared middleware can return `413` or `429` before the handler.

Ask for explicit operator action to publish. A returned transaction hash does not establish confirmation or registry verification. Check the transaction and the matching report and source hashes on the intended chain and realm before showing verified status.

**Request:**
```json
{
  "analysisId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response (`200 OK`):**
```json
{
  "txHash": "abcdef...",
  "reportHash": "...",
  "sourceHash": "...",
  "network": "testnet",
  "explorerUrl": "https://gnoscan.io/tx/abcdef...?chainId=testnet"
}
```

### `GET /api/registry/verify/:reportHash` *(when `ENABLE_REGISTRY=true`)*

Queries `GetReport` on the on-chain realm via `vm/qeval`.

**Response (`200 OK`):**
```json
{
  "found": true,
  "reportHash": "...",
  "sourceHash": "...",
  "analyzerVersion": "0.1.0",
  "riskClassification": "HIGH",
  "publisher": "g1...",
  "publishedAt": 12345
}
```
If not found, HTTP `200` includes `found: false` and zero values for the other fields. Verify requires no Publish token. An invalid hash sent to the route returns `400`, lookup or RPC failure returns `502`, and an absent or unmatched route returns `404`. `publishedAt` is block height. The response does not identify the chain or confirm a publication transaction.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(required unless `MOCK_AI=true`)* | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model ID |
| `MOCK_AI` | `false` | Use deterministic canned AI responses (for local dev/CI) |
| `GNO_NETWORK` | `testnet` | Selects Testnet or Mainnet RPC configuration and legacy explorer labels |
| `GNO_CHAIN_ENVIRONMENT` | `unknown` | Operator declaration for capabilities. Set `local` for gnodev, or `testnet` or `mainnet` to match the configured public target |
| `GNO_MAINNET_RPC_URL` | `https://rpc.gno.land/` | Mainnet (`gnoland-1`) RPC endpoint |
| `GNO_TESTNET_RPC_URL` | `https://rpc.testnet.gno.land/` | Testnet RPC endpoint |
| `GNO_REALM_PATH` | `gno.land/r/yourorg/report_registry` | On-chain registry realm path |
| `GNO_DEPLOYER_MNEMONIC` | *(empty)* | 12/24-word mnemonic recovered in memory to sign `Publish` txs (keep on one line; never commit or log) |
| `ENABLE_REGISTRY` | `false` | Registers Publish and Verify routes. Publish additionally requires its bearer policy |
| `REGISTRY_PUBLISH_TOKEN` | *(empty)* | Server-side operator secret. At least 32 characters from ASCII letters, digits, `.`, `_`, `~`, `+`, `/`, and `-`, with optional trailing `=` padding. Missing or invalid values disable Publish |
| `API_BIND_HOST` | *(empty)* | HTTP bind host. Empty preserves the deployment wildcard. Accepts `localhost` or an unbracketed IPv4 or IPv6 address without a port or zone |
| `PORT` | `8080` | HTTP server port |
| `ALLOWED_ORIGINS` | `http://localhost:5173,https://realmguard.vercel.app` | Comma-separated CORS origins |
| `MAX_SOURCE_BYTES` | `102400` | Max source payload bytes (100 KiB) |
| `MAX_SOURCE_LINES` | `5000` | Max source line count |
| `AI_TIMEOUT_SECONDS` | `15` | Timeout for Gemini API calls |
| `RPC_TIMEOUT_SECONDS` | `15` | Timeout for Gno RPC calls |
| `RATE_LIMIT_PER_MINUTE` | `10` | Per-IP token bucket limit |
| `CACHE_SIZE` | `100` | LRU cache capacity |
| `CACHE_TTL_MINUTES` | `30` | Cache entry TTL |

---

## Local Development

```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY (or set MOCK_AI=true)
go run ./cmd/api
```

Run in mock mode without any API keys:

```bash
MOCK_AI=true go run ./cmd/api
```

---

## Testing

```bash
# Offline deterministic test suite (uses MOCK_AI=true)
MOCK_AI=true go test ./... -v

# Or via Makefile
make test
```

---

## Docker

```bash
docker build -t realmguard-api .
docker run --rm -p 8080:8080 --env-file .env realmguard-api
```

---

## Fly.io Deployment

```bash
fly launch --no-deploy
fly secrets set GEMINI_API_KEY=... GNO_DEPLOYER_MNEMONIC="..."
fly deploy
fly logs
curl https://realmguard-api.fly.dev/api/health
```

Before the hackathon deadline, once the Mainnet realm is deployed:

```bash
fly secrets set GNO_NETWORK=mainnet GNO_REALM_PATH=gno.land/r/<org>/report_registry ENABLE_REGISTRY=true
```

---

## On-Chain Registry Deployment (Testnet & Mainnet)

1. Test the realm locally with the installed Gno v1.8.1 toolchain:
   ```bash
   cd gno/report_registry
   export PATH="$HOME/.gno/bin:$PATH"
   export GNOROOT="$HOME/.gno/src"
   gno lint .
   gno test . -v
   ```
2. Follow the official Gno deployment guide: https://docs.gno.land/builders/deploy-packages
3. **Testnet:** Fund your deployer key via https://faucet.gno.land, deploy `gno/report_registry/report_registry.gno`, and verify `Render` and `txHash` on https://gnoscan.io.
4. **Mainnet (`gnoland-1`):** Deploy the identical realm to `https://rpc.gno.land/`, set `GNO_NETWORK=mainnet`, and re-verify the publish + verify roundtrip.

### Local `gnodev` Integration (Local Chain Only)

The operator completed the browser Analyze → Publish → Verify flow in Mock AI mode on the disposable `realmguard-funded-demo` chain. A separate read-only RPC check confirmed the matching record and successful transaction at block 3. See [the local evidence](../docs/CURRENT_STATE.md#verified-local-publish-and-registry-roundtrip) for the receipt. The launch settings for that isolated configuration are below.

```bash
export API_BIND_HOST=127.0.0.1             # restrict the API to loopback
export GNO_NETWORK=testnet                 # selects the RPC slot
export GNO_CHAIN_ENVIRONMENT=local        # capabilities label for this deployment
export GNO_TESTNET_RPC_URL=http://127.0.0.1:26667
export GNO_REALM_PATH=gno.land/r/dev/report_registry
export ENABLE_REGISTRY=true
export MOCK_AI=true                        # deterministic local demo
```

When a `local` registry is enabled and both signer and operator credentials are configured, the API requires a numeric loopback bind address. Before any signing-enabled test, confirm the API startup log shows the bound address and run `ss -ltnp 'sport = :8080'` on the API host (adjust the port if configured). Confirm the API process listens on `127.0.0.1:8080` for this setup. A wildcard listener such as `0.0.0.0:8080`, `*:8080`, or `[::]:8080` fails the local prerequisite. CORS does not authenticate callers. The Publish bearer guard still applies.

Bind-host validation and actual socket logging are in `2f203cda8360a2a1647d65da9cf0477ca8086c8e`. Provision the funded local signer and the operator token privately through the server secret configuration. Then call `POST /api/analyze`, authenticated `POST /api/registry/publish`, and read-only `GET /api/registry/verify/:reportHash`.

**Important:** `GNO_NETWORK=testnet` makes the API report `network: "testnet"` and build a Gnoscan testnet URL, but a `gnodev` transaction is local-only. It is not on public Gno Testnet and will not appear on Gnoscan.

### Publisher Key Configuration

`Publish` recovers the signing key from `GNO_DEPLOYER_MNEMONIC` with `keys.NewInMemory()` and does not read the CLI's on-disk `~/.config/gno` keybase. Keep the mnemonic on a single line (space-separated), quote it if your `.env` loader requires, and never commit or log it. A safer self-hosted keybase option and its trade-offs are documented in `docs/DECISIONS.md` #10.

---

## Limitations

- **Not a formal audit:** Heuristic static checks and LLM explanations assist developer review; they do not prove contract correctness or absence of bugs.
- **Static heuristics:** Pattern-based checks (`RG-001`–`RG-006`) may produce false positives or miss complex cross-function vulnerabilities.
- **AI grounding:** Gemini outputs are strictly schema-validated and cross-checked against AST line numbers and source substrings, yet AI explanations can still be incomplete or inaccurate.
- **Ephemeral storage:** Submitted source code and reports are stored only in bounded in-memory LRU cache and never persisted to disk.

---

## Hackathon Compliance Notes

- **Dual-network support:** Supports both Gno.land Testnet and Mainnet (`gnoland-1`, `https://rpc.gno.land/`) via `GNO_NETWORK`.
- **Naming:** Project and module paths (`github.com/yourorg/realmguard/backend`) avoid the `"Gno"` prefix.
- **Public availability:** Configured for Fly.io public HTTPS deployment with `/api/health` checks.
- **Secret hygiene:** `.env` is excluded via `.gitignore`; secrets are injected via environment variables / `fly secrets`.
