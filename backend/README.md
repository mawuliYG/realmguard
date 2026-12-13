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

Base path: `/api` (JSON only). Errors follow `{ "error": "...", "code": <status> }`.

### `GET /api/health`

Always returns HTTP `200` with current downstream status (`"connected"` or `"unreachable"`).

```json
{
  "status": "ok",
  "version": "0.1.0",
  "gnoRpc": "connected",
  "gemini": "connected"
}
```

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
If not found: `{ "found": false, ... }` with HTTP `200`.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(required unless `MOCK_AI=true`)* | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model ID |
| `MOCK_AI` | `false` | Use deterministic canned AI responses (for local dev/CI) |
| `GNO_NETWORK` | `testnet` | Target Gno network (`testnet` or `mainnet`) |
| `GNO_MAINNET_RPC_URL` | `https://rpc.gno.land/` | Mainnet (`gnoland-1`) RPC endpoint |
| `GNO_TESTNET_RPC_URL` | `https://rpc.testnet.gno.land/` | Testnet RPC endpoint |
| `GNO_REALM_PATH` | `gno.land/r/yourorg/report_registry` | On-chain registry realm path |
| `GNO_DEPLOYER_MNEMONIC` | *(empty)* | 12/24-word mnemonic recovered in memory to sign `Publish` txs (keep on one line; never commit or log) |
| `ENABLE_REGISTRY` | `false` | Enable `/api/registry/publish` and `/api/registry/verify/:reportHash` |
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

The analyze -> publish -> verify flow has been exercised end-to-end against a locally running `gnodev` node. To run it locally:

```bash
export GNO_NETWORK=testnet                 # configuration label only for a local chain
export GNO_TESTNET_RPC_URL=http://127.0.0.1:26657
export GNO_REALM_PATH=gno.land/r/dev/report_registry
export ENABLE_REGISTRY=true
export GNO_DEPLOYER_MNEMONIC="..."         # inject via secret; one line; never commit or log
```

Then call `POST /api/analyze`, `POST /api/registry/publish`, and `GET /api/registry/verify/:reportHash`.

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
