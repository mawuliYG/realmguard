# Current State

Registry integration checked offline on `2026-12-16`. Earlier sprint results below describe their respective revisions.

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

### Gno Report Registry (Local v1.8.1 Toolchain)
- Hardened source and tests match `66411155ce20d505daf1cfac8aa0623b67e18b0b`. The empty publisher disables writes. Tests inject a user and exercise caller checks, duplicate rejection without mutation, canonical hashes, version and risk validation, lookup and bounded rendering. See decision #11.
- From `backend/gno/report_registry` with the Gno environment below, `gno version` reported v1.8.1, `gno lint .` passed and `gno test . -v` passed all six tests.
- From `backend/`, `GOCACHE="$(mktemp -d /tmp/realmguard-go-cache.XXXXXXXX)" GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off mise exec go@1.24.13 -- go test -count=1 ./internal/services/registry ./internal/handlers ./internal/config ./cmd/api` passed all four packages. No live RPC or browser checks were run during integration.

### Local Gno Registry End-to-End Integration (`gnodev`, Local Chain Only)
- **Verified end-to-end** on `2026-12-13` against a **locally running `gnodev`** node at `127.0.0.1:26657`. This is **not** a public Gno Testnet or Mainnet deployment.
  - `POST /api/analyze` on an ad-hoc `sample.gno` -> `200`; analyzer `0.1.0`, `riskLevel: "INFO"`, `aiUsed: true` (Gemini assistance enabled), 0 findings.
  - `POST /api/registry/publish` -> `200 OK`; tx `4c58e594f832c8d9b5c2261ca0122582acbd9f57cdc6badc0ab5212d6580cd7c`, reportHash `896439057d4117dbd37bd92b8631811ec4044fc38dbf58ba81446979868e7ffc`, sourceHash `f938f43ee987bb6eceb695d9c00d9aa537e682a6998313c3fa9e09abebb08f6d`.
  - `GET /api/registry/verify/:reportHash` -> `200 OK`; `found: true`, analyzer `0.1.0`, risk `INFO`, publisher `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh`, `publishedAt: 9`.
  - Flow: source -> static analysis/Gemini -> report -> canonical JSON + SHA-256 hashing -> Go publisher -> Gno `report_registry` realm -> QEval verification.
- **Network labeling caveat:** the API reports `network: "testnet"` and builds a `https://gnoscan.io/...?chainId=testnet` URL from `GNO_NETWORK=testnet`. These are configuration labels only; the local `gnodev` tx does not exist on public Gno Testnet and will not appear on Gnoscan.
- **Publisher key handling:** `Publish` recovers the signing key from `GNO_DEPLOYER_MNEMONIC` in memory (`keys.NewInMemory()`) and does not read the on-disk `~/.config/gno` keybase. See `docs/DECISIONS.md` #10 for the review and recommended keybase follow-up.

### Live External Smoke Tests (`MOCK_AI=false`, `ENABLE_REGISTRY=false`, `gemini-3.5-flash-lite`)
- `GET /api/health` → `200`: `gemini: "connected"` (live `ListModels` check), `gnoRpc: "unreachable"` (against `https://rpc.testnet.gno.land/`).
- `POST /api/analyze` on `samples/vault.gno` → `200` (`aiUsed: true`, `riskLevel: "HIGH"`, 2 non-duplicate `RG-001` findings + AI summary + disclaimer).
- `POST /api/explain` on cached `vault.gno` analysis → `200` (grounded plain-text remediation answer).
- `POST /api/analyze` on `samples/pointer_leak.gno` → `200` (`aiUsed: true`, `riskLevel: "MEDIUM"`, `RG-002-f1`).
- `POST /api/analyze` on `samples/safe_counter.gno` → `200` (`aiUsed: true`, `riskLevel: "INFO"`, 0 findings).
- `POST /api/analyze` on `samples/malformed.gno` → `422` (`syntax error at line 9, column 3: expected '}', found 'EOF'`).

## Historical readiness snapshot (2026-12-14, superseded by later sprint and Onyx results)

- **Frontend automated verification (2026-12-14):** installed dependencies and cached pnpm 10.34.10 passed `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run` (28 tests in two files), and `pnpm run build`. The analyze contract in `38b7a64a9421e971fde85c2aa0665f68895ba341` matches the Go response. The adapter retains the server timestamp and metadata, submitted filename, and disclaimer. The browser labels its local fingerprint SHA-256 when Web Crypto is available and FNV-1a 32-bit otherwise.
- **Demo fallback:** a configured API can fall back on an unreachable request, a client deadline, or HTTP 502/503/504 when enabled. Backend input rejection, malformed responses, and local report-processing errors propagate. With no endpoint the frontend uses its standalone demo engine.
- **Reported browser result and open checks:** the user reported a successful prior browser analysis run. The tracked record does not identify the exact revision or CORS, 413, and fallback coverage. This session ran automated checks only. Repeat the browser matrix with the final revision under separate authorization.
- **Incomplete UI:** explain and verify client helpers have no UI callers, publish has no UI, and the trust panel, metrics, and network selector still use sample or local state.
- **Public Gno RPC & On-Chain Realm (`ENABLE_REGISTRY=true`)**:
  - `backend/gno/report_registry/report_registry.gno` passes local `gno lint .` / `gno test . -v` and has completed a local `gnodev` publish/verify roundtrip, but has NOT been deployed to public Testnet or Mainnet.
  - `Client.Publish` and `Client.Verify` against public Gno Testnet/Mainnet RPC nodes are NOT yet tested end-to-end.
- **Handlers for Health & Registry HTTP Routes**: `handlers/health.go` and `handlers/registry.go` compile cleanly, but do not yet have dedicated `httptest` unit tests (`health_test.go` / `registry_test.go` were not in the required test list).
- **Docker & Fly.io Deployment**: `Dockerfile` and `fly.toml` have NOT been built/run locally (`docker` CLI returned permission denied on `/var/run/docker.sock`) or deployed to Fly.io (`flyctl` not installed).
- **Git snapshot before the documentation commit:** `main` at `38b7a64a9421e971fde85c2aa0665f68895ba341`, five commits ahead of local `origin/main`. Only the five tracking documents were modified and unstaged, and there were zero untracked files. The documentation-only commit adds one local commit. Check `git status --short --branch` for current state before remote synchronization.

## Known Limitations

- Static rules `RG-001`–`RG-006` use single-file AST + body-text heuristics and may have false positives/negatives across complex multi-file or helper-delegated contracts.
- `middleware/ratelimit.go`, `middleware/cors.go`, and `internal/validator/validator.go` rely on compilation, `go vet`, and router integration rather than standalone unit tests.
- The publisher only supports mnemonic-based signing via `GNO_DEPLOYER_MNEMONIC`; it does not load an existing on-disk Gno keybase (`~/.config/gno`). The recommended keybase follow-up and trade-offs are in `docs/DECISIONS.md` #10.
- The local `gnodev` integration used an ad-hoc `sample.gno`; it is not one of the tracked files in `backend/samples/`.

## Test Run Summary (`2026-12-13`)

### Gno Registry Contract (`gno` / `gnokey` / `gnodev` v1.8.1)
Run from `backend/gno/report_registry/` with `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`:

- `gno lint .`: PASS (exit 0)
- `gno test . -v`: PASS (4 tests: `TestPublishAndGetReport`, `TestGetUnknownReport`, `TestPublishExistingHashOverwrites`, `TestRender`)
- Before migration, both commands failed with `package std is not in std (.../gnovm/stdlibs/std)` / `open .../gnovm/stdlibs/std: no such file or directory`.

### Backend Go Suite
Command:
`MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...`

- `github.com/yourorg/realmguard/backend/internal/cache`: PASS (`0.118s`)
- `github.com/yourorg/realmguard/backend/internal/handlers`: PASS (`0.054s`)
- `github.com/yourorg/realmguard/backend/internal/services/ai`: PASS (`0.042s`)
- `github.com/yourorg/realmguard/backend/internal/services/analyzer`: PASS (`0.036s`)
- `github.com/yourorg/realmguard/backend/internal/services/parser`: PASS (`0.024s`)
- `github.com/yourorg/realmguard/backend/internal/services/registry`: PASS (`0.036s`)
- Packages with `[no test files]`: `cmd/api`, `internal/config`, `internal/middleware`, `internal/models`, `internal/validator`
- `go vet ./...`: PASS (exit 0)
- `go build ./cmd/api`: PASS (exit 0)
- `git diff --check` (repository root): PASS (exit 0)

## Automated Verification (2026-12-14 Readiness Work)

- From `backend/`, `GOPROXY=off GOSUMDB=off GOTELEMETRY=off MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...` passed.
- From `backend/gno/report_registry/` with `PATH="$HOME/.gno/bin:$PATH" GNOROOT="$HOME/.gno/src" GOPROXY=off GOSUMDB=off`, `gno lint .` and `gno test . -v` passed (four tests).
- From the repository root, `git diff --check` and `git diff --check origin/main...HEAD` passed.


## MVP Sprint 1 Backend Verification

On the Sprint 1 working tree, later captured in `c5cbad514bc19572581a2fba78680a1d78246b14`, automated tests cover the Health response, capability fields and instance header, actual Gno-source analysis, allowed-origin preflight, disabled or unauthorized signing, canonical hashes passed to a registry double, Verify success/miss/error, and cached, expired, and invalid Explain requests. The draft product spec branch and existing frontend contracts were preserved.

| From | Command | Result |
|---|---|---|
| `backend/` | `GOPROXY=off GOSUMDB=off GOTELEMETRY=off GOTOOLCHAIN=local MOCK_AI=true mise exec go@1.24.13 -- go test -count=1 ./...` | Pass |
| `backend/` | `GOPROXY=off GOSUMDB=off GOTELEMETRY=off GOTOOLCHAIN=local MOCK_AI=true mise exec go@1.24.13 -- go vet ./...` | Pass |
| `backend/` | Same environment and toolchain, `go build -o <temporary-file> ./cmd/api` | Pass |
| `backend/gno/report_registry/` | `gno lint .` and `gno test . -v` with local Gno 1.8.1 on PATH, `GNOROOT=$HOME/.gno/src`, `GOPROXY=off`, and `GOSUMDB=off` | Lint and four tests pass |
| Root | `git diff --check` | Pass |

There is no new live test evidence. The capability environment is operator-declared. The browser does not yet consume the new contract, and neither the authenticated local roundtrip nor public chain or deployment has been exercised in this sprint.

## MVP Sprint 2 Frontend Verification

In the integrated implementation `c5cbad514bc19572581a2fba78680a1d78246b14`, API reports retain their original API URL, backend instance ID, and analysis ID. Explain and Publish refresh capabilities and require the same endpoint and instance. Demo and sample reports cannot perform either action. Standalone Verify uses the configured registry without requiring an analysis ID or token.

The report UI supports explicit local operator Publish on a loopback endpoint with the backend declaring `local` and enabling publication. The token is cleared from the form on submission or close and travels only in that Publish request's authorization header. Receipts and uncertain outcomes live in session report state. A registry lookup can confirm that recorded hashes match, while transaction confirmation is outside the current API contract. The capability environment and realm are operator-declared. The dashboard no longer displays a fabricated attestation and now labels sample metrics and seeded reports.

| Check | Result |
|---|---|
| Frontend `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run`, and `pnpm run build` using installed dependencies and cached pnpm 10.34.10 | All passed. 63 tests across three files. |
| Offline Go tests, vet, and build using the Sprint 1 commands above | All passed. |
| Local `gno lint .` and `gno test . -v` with the Sprint 1 settings | Lint passed and all four realm tests passed. |
| `git diff --check` | Passed. |

Sprint 2 adds mocked transport and UI evidence. Historical browser analysis and local `gnodev` roundtrip evidence predates this integration. Final browser and CORS verification, authenticated local publication, and public network testing remain pending. No service, live provider, or chain was used in this sprint.

## MVP Sprint 3 Live Analyze and Explain (2026-12-15)

On the Sprint 1 and 2 working tree, Go 1.24.13 and Vite served `localhost:8080` and `localhost:5173` with mock AI, registry routes disabled, and browser demo fallback off. Real HTTP verified health and capabilities, stable instance ID, CORS preflights (`204`), Analyze (`200` and malformed source `422`), Explain (`200`, blank `400`, missing analysis `404`), and the disabled read-only Verify route (`404`). Headless Chromium rendered the live API report and mock AI answer using the original analysis ID. A deliberately substituted absent ID exercised real `404` recovery and question retention. The browser blocked Explain and Publish after an API endpoint change and for demo and seeded reports.

The walkthrough issued zero Publish requests. No gnodev listener was found. The realm manifest names `gno.land/r/dev/report_registry`. The walkthrough services were shut down. There was no application change or new offline suite run. Authorized local registry publication and lookup on an enabled realm remain separate checks.

## Integrated MVP Commit and Final Offline Checks (2026-12-15)

The completed application and test changes are committed locally as `c5cbad514bc19572581a2fba78680a1d78246b14`. The final pre-commit rerun passed frontend lint, typecheck, build, and 63 tests on pinned pnpm 10.34.10. The offline Go suite and the local Gno lint and four realm tests passed with the commands recorded above. Git whitespace checks and a redacted credential-pattern scan passed. Chromium Analyze/Explain evidence above is from the live mock-AI walkthrough with registry disabled.

Sprint 4A verified the loaded local realm and read-only lookup against the real loopback RPC. In-process Verify returned `200` with `found: false` for fresh-state misses, `400` for a malformed hash, and `502` for an unavailable RPC or realm. At that Sprint 4A checkpoint, the current implementation had no verified Publish/Verify transaction roundtrip. The local signer needs funding, operator credentials need safe provisioning, and the enabled API needs a verified loopback restriction. There is no public Testnet or Mainnet deployment evidence.

## Local Publish Bind and Readiness

Commit `2f203cda8360a2a1647d65da9cf0477ca8086c8e` adds `API_BIND_HOST` with a backward-compatible wildcard default. Local registry mode with both credentials configured requires a numeric loopback bind. Offline verification passed for `go test -count=1 ./...`, `go vet ./...`, and `go build -o <temporary-path> ./cmd/api` using Go 1.24.13 via mise with `GOPROXY=off GOSUMDB=off GOTELEMETRY=off GOTOOLCHAIN=local MOCK_AI=true`. No frontend files changed.

The initial read-only check targeted `realmguard-local` at `127.0.0.1:26657`, where the registry was loaded and the historical public signer had no account and no funds. The inherited environment contained neither Publish credential variable at that checkpoint. The later browser run used the separate funded chain described below.

## Verified Local Publish and Registry Roundtrip

The operator reported one explicit browser Publish followed by a matching registry lookup in Mock AI mode. The independent check used read-only Gno RPC. It confirmed chain identity, realm availability, and the exact registry fields below. Inspection also showed the private API listening on `127.0.0.1:8080`.

| Evidence | Value |
|---|---|
| Chain and RPC | `realmguard-funded-demo` at `http://127.0.0.1:26667` |
| Realm | `gno.land/r/dev/report_registry` |
| Transaction hash | `278a300d8481d5611da2370ffa9d8c1ca2ae56502c819f146019ef8628ebada5` |
| Canonical report hash | `fc0f835734dea9e9fe95befbee74db2772d6f3a4e95c35a02cf197dd9654917f` |
| Canonical source hash | `3be1b098043ffd3bfec929e0e2902bf610aa0b004c997525aae81ad24b9c6fcd` |
| Publisher | `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh` |
| Registry result | `found: true`, risk `HIGH`, analyzer `0.1.0`, published at block `3` |

The transaction RPC independently returned the exact transaction hash at block `3` with successful execution. This establishes local confirmation separately from the presence of the registry record. The browser interaction remains operator-reported, and the independent check did not re-exercise the browser, send a Publish request, or sign anything. The chain is disposable and local. The result does not establish a formal audit, public deployment, or public-chain verification.

The pre-commit offline Go suite, vet and build passed with Go 1.24.13 via mise and the offline environment recorded above. Git whitespace checks and a redacted credential-pattern scan passed.

## Reactive Security Overview Metrics

The Security Overview aggregates individual findings from completed Live API reports retained in the current browser session. Critical, High, Medium, and Low each have a card. Informational findings are counted separately. Demo and seeded sample records do not contribute. Adding or replacing a report, resetting history, or returning to the Overview reflects the current app state without a refresh. These are session-history counts, not global statistics. They follow the existing 20-record history cap and reset when the app reloads.

Using the installed dependencies and pinned pnpm 10.34.10, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run` (68 tests in four files), and `pnpm run build` all passed. No backend or chain tests were needed for this frontend-only change.


## Verified Public Onyx Registry Deployment

Historical evidence from `8af3dd46eda8963e9015caeee4cdecf7515dd7f1`. The Onyx artifact used the public module path and configured publisher below. The local source keeps the publisher blank.

| Evidence | Value |
|---|---|
| Network | Onyx Testnet, `onyx-1` |
| Public RPC | `https://rpc.onyx.testnets.gno.land:443` |
| Realm | `gno.land/r/g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh/report_registry/v1` |
| Public URL | [Onyx registry](https://onyx.testnets.gno.land/r/g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh/report_registry/v1) |
| Deployer and publisher | `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh` |
| GPAS review | [Passing verdict](https://gpas.onyx.testnets.gno.land/?path=gno.land%2Fr%2Fg1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh%2Freport_registry%2Fv1) recorded for this package |
| Package status | A subsequent independent read-only `vm/qpkgmeta_json` query returned `live`. The approval and activation heights are unspecified. |
| Deployment transaction | `drqfyPGhRSUpxiTgmZkAETxEHrJpJpsPf+/CdLFbbUw=`, block `1875318`, gas used `6503305` |
| First verified report publication | `kRi1ZVVPSBMXS+YPvEBVHNeHV1dLcB8TFkTWTN20fsc=`, block `1875469`, gas used `3165800` |
| Publish cost | Operator reported `110400ugnot` total. The receipt independently reported `106400ugnot` in storage for `1064` bytes. |
| Report hash | `fc0f835734dea9e9fe95befbee74db2772d6f3a4e95c35a02cf197dd9654917f` |
| Source hash | `3be1b098043ffd3bfec929e0e2902bf610aa0b004c997525aae81ad24b9c6fcd` |
| Report metadata | Analyzer `0.1.0`, risk `HIGH`, published at block `1875469` |

Independent read-only `/status`, `vm/qpkgmeta_json`, `vm/qeval`, and `/tx` queries confirmed the chain, live package, all six `GetReport` fields, and successful execution of both operator-supplied transaction hashes. The public realm source matched the reviewed Onyx artifact byte-for-byte. The public manifest retained the reviewed module and language version and carries an on-chain `[addpkg]` metadata section. The deployed publisher is the fixed direct-user signer. Relay realms and duplicate hashes are rejected by the reviewed implementation.

The operator published the hashes and metadata of an analysis generated previously in the local demo. Onyx stored the registry record. The local browser roundtrip and the public Onyx transactions are separate evidence. Browser-based public publishing has not been validated. Mainnet deployment and production readiness are pending. A registry record is a publisher attestation and does not constitute a formal audit.

Mainnet remains blocked on account and custody approval, confirmed funding, namespace checks, artifact review and explicit deployment authorization. No mainnet deployment is recorded.
