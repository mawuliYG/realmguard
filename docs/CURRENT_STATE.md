# Current State

Last verified: `2026-12-13`

## Working & Verified

### Offline Unit & Handler Tests (`MOCK_AI=true`)
- **Configuration & Models** (`internal/config`, `internal/models`):
  - Loads env vars, validates `GNO_NETWORK` (`testnet` | `mainnet`), byte/line/cache limits, and `GEMINI_API_KEY` requirement when `MOCK_AI=false`. Default `GEMINI_MODEL` is `gemini-3.5-flash-lite`.
- **Input Validator & Middleware** (`internal/validator`, `internal/middleware`):
  - Enforces empty checks (`400`), `MAX_SOURCE_BYTES` / `MAX_SOURCE_LINES` (`413`), `BodySizeLimit`, CORS, `X-Request-ID`, body-less request logger, and per-IP rate limiting (`429`).
- **Expirable LRU Cache** (`internal/cache`):
  - Thread-safe put/get and TTL expiry verified via unit tests.
- **Gno AST Parser** (`internal/services/parser`):
  - Uses `gnolang/gno` (`gnovm/pkg/parser` + `gnovm/pkg/gnolang`) without executing code. Verified against `vault.gno`, `malformed.gno`, empty input, and mixed exported/unexported functions.
- **Static Analyzer (`RG-001`..`RG-006`)** (`internal/services/analyzer`):
  - All 6 rules (`RG-001` Missing Caller Check, `RG-002` Mutable State Exposure, `RG-003` Unsafe Import, `RG-004` Unbounded Loop, `RG-005` Render Input Injection, `RG-006` IsUserCall Misuse), severity/line sorting, stable IDs, and `ComputeRiskLevel` verified against `safe_counter.gno`, `vault.gno`, `pointer_leak.gno`, and per-rule positive/negative cases.
- **AI Service & Validator** (`internal/services/ai`):
  - `MOCK_AI=true` deterministic responses, prompt delimiter structure, strict `DisallowUnknownFields` decoding, `validator/v10` checks, AST/static line cross-check, and source-substring evidence cross-check all verified.
- **Registry Hashing, QEval Parsing & Mock RPC** (`internal/services/registry`):
  - Deterministic `CanonicalizeReport`, `ComputeHashes`, `parseQEvalReport` (found / zero-value / malformed), hex validation against QEval injection, `ExplorerURL`, and mocked `Health`/`Verify` verified.
- **HTTP Handlers & Server Binary** (`internal/handlers`, `cmd/api`):
  - `/api/analyze` (400, 413, 422, 200 with `MOCK_AI=true`, AI failure fallback to static-only, duplicate/`both` AI finding merging), `/api/explain` (404, 200 with `MOCK_AI=true`, 502 on AI failure) verified with `httptest`.
  - Binary builds cleanly with `go build ./cmd/api` and `go vet ./...` reports zero issues.

### Live External Smoke Tests (`MOCK_AI=false`, `ENABLE_REGISTRY=false`, `gemini-3.5-flash-lite`)
- `GET /api/health` → `200`: `gemini: "connected"` (live `ListModels` check), `gnoRpc: "unreachable"` (against `https://rpc.testnet.gno.land/`).
- `POST /api/analyze` on `samples/vault.gno` → `200` (`aiUsed: true`, `riskLevel: "HIGH"`, 2 non-duplicate `RG-001` findings + AI summary + disclaimer).
- `POST /api/explain` on cached `vault.gno` analysis → `200` (grounded plain-text remediation answer).
- `POST /api/analyze` on `samples/pointer_leak.gno` → `200` (`aiUsed: true`, `riskLevel: "MEDIUM"`, `RG-002-f1`).
- `POST /api/analyze` on `samples/safe_counter.gno` → `200` (`aiUsed: true`, `riskLevel: "INFO"`, 0 findings).
- `POST /api/analyze` on `samples/malformed.gno` → `422` (`syntax error at line 9, column 3: expected '}', found 'EOF'`).

## Implemented but Untested Against Live External Systems

- **Live Gno RPC & On-Chain Realm (`ENABLE_REGISTRY=true`)**:
  - `backend/gno/report_registry/report_registry.gno` has NOT been tested with `gno test` / `gnodev` (no `gno` CLI installed on host) and is NOT yet deployed to Testnet or Mainnet.
  - `Client.Publish` and live `Client.Verify` against real Gno Testnet/Mainnet RPC nodes are NOT yet tested end-to-end.
- **Handlers for Health & Registry HTTP Routes**: `handlers/health.go` and `handlers/registry.go` compile cleanly, but do not yet have dedicated `httptest` unit tests (`health_test.go` / `registry_test.go` were not in the required test list).
- **Docker & Fly.io Deployment**: `Dockerfile` and `fly.toml` have NOT been built/run locally (`docker` CLI returned permission denied on `/var/run/docker.sock`) or deployed to Fly.io (`flyctl` not installed).
- **Git Repository**: Initialized at `/home/ygmawuli/Work/realmguard` (`master`, commit `9688150`); local uncommitted changes exist for `GEMINI_MODEL` update, finding deduplication, docs, and untracked `AGENTS.md` (and git-ignored `backend/.env`).

## Known Limitations

- Static rules `RG-001`–`RG-006` use single-file AST + body-text heuristics and may have false positives/negatives across complex multi-file or helper-delegated contracts.
- `middleware/ratelimit.go`, `middleware/cors.go`, `handlers/health.go`, `handlers/registry.go`, and `internal/validator/validator.go` rely on compilation, `go vet`, and router integration rather than standalone unit tests.

## Test Run Summary (`2026-12-13`)

Command:
`MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...`

- `github.com/yourorg/realmguard/backend/internal/cache`: PASS (`0.106s`)
- `github.com/yourorg/realmguard/backend/internal/handlers`: PASS (`0.050s`)
- `github.com/yourorg/realmguard/backend/internal/services/ai`: PASS (`0.043s`)
- `github.com/yourorg/realmguard/backend/internal/services/analyzer`: PASS (`0.037s`)
- `github.com/yourorg/realmguard/backend/internal/services/parser`: PASS (`0.024s`)
- `github.com/yourorg/realmguard/backend/internal/services/registry`: PASS (`0.037s`)
- Packages with `[no test files]`: `cmd/api`, `internal/config`, `internal/middleware`, `internal/models`, `internal/validator`
- `go vet ./...`: PASS (exit 0)
- `go build ./cmd/api`: PASS (exit 0)
