# Agent Handover Document

## Current handover (2026-12-16)

- **Committed baseline:** `feature/integrate-hardened-registry` starts at `origin/main` (`5490acc3aa83d21d4dc019c0f94a29329e0bb852`, PR #5). No integration commit. The original hardening branch remains at `8af3dd46eda8963e9015caeee4cdecf7515dd7f1`.
- **Modified, unstaged:** `backend/gno/report_registry/report_registry.gno`, `backend/gno/report_registry/report_registry_test.gno`, `backend/README.md`, `docs/CHANGELOG.md`, `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, `docs/HANDOVER.md`, `docs/NEXT_STEPS.md`, `docs/PROJECT_CONTEXT.md`. Nothing staged or untracked.
- **Review:** Both Gno blobs match `66411155ce20d505daf1cfac8aa0623b67e18b0b`. Inspect `Publish`, `GetReport` and `Render` alongside `backend/internal/services/registry/publisher.go`. The runtime supplies the realm, leaving four string arguments and the same six lookup fields. The blank publisher disables writes. Preserve it and the local module path.
- **Offline checks:** Gno v1.8.1 lint and six tests passed. Registry, handlers, config and API Go tests passed. See [commands and historical Onyx evidence](CURRENT_STATE.md). No new browser, network or deployment tests. The local browser demo predates hardening. Onyx CLI publication and read-only lookup were separate. Public browser Publish remains disabled.
- **Next:** Review the nine-file diff. The eight-file review in `NEXT_STEPS.md` predates the project context correction. Get separate authorization before staging, committing, pushing the named feature branch or opening a PR. The upstream is currently `origin/main`. Mainnet needs approved accounts, funding, reviewed artifact and deployment authorization.

The following snapshots describe earlier revisions. Use the current handover above for outstanding work.

## 1. Project Overview

**RealmGuard** is an AI-powered Gno smart contract explainer and static security analysis service for the Gnome Tavern Hackathon (Gno.land). The backend (`realmguard/backend/`) is a Go HTTP API built with Gin, `gnolang/gno` AST tooling, Google Gemini API, an expirable in-memory LRU cache, and an optional Gno.land on-chain report registry (`report_registry.gno`). The merged frontend (`frontend/`) is a React/Vite/TS app.

- **Workspace root:** `.` (repository root)
- **Backend root:** `backend`
- **Frontend root:** `frontend`
- **Docs root:** `docs`
- **Git snapshot before the documentation commit:** `main` at `38b7a64a9421e971fde85c2aa0665f68895ba341`, five commits ahead of the existing local `origin/main` reference. The five tracking docs were the only modified files, with nothing staged and nothing untracked. The documentation commit brings the expected count to six ahead with a clean working tree. The local reference may differ from GitHub.
- **Committed:** `38b7a64a9421e971fde85c2aa0665f68895ba341` contains the frontend API fixes and both regression test files, following `562ad96` (frontend P0 integration), `ff2743e` (frontend merge), `1410f2d` (registry docs), and `ce96ee3` (realm migration and tests).
- **Pending at the snapshot:** the documentation-only commit covers `docs/{CHANGELOG,CURRENT_STATE,HANDOVER,NEXT_STEPS,PROJECT_CONTEXT}.md`.
- **Verified after implementation:** frontend lint, typecheck, build, and 28 tests across two files under cached pnpm 10.34.10, plus offline Go tests, Gno lint, four Gno realm tests, and both Git whitespace checks.
- **Reported previously:** live Gemini smoke tests, the local `gnodev` roundtrip, and a user-reported browser analyze success. The final browser/CORS matrix, Docker/Fly, and public Testnet/Mainnet verification remain pending.

## Historical Local Git Handover (2026-12-15)

- Branch `feature/mvp-backend-readiness` contains implementation commit `c5cbad514bc19572581a2fba78680a1d78246b14` with 28 application and test files. This documentation-only follow-up covers `backend/README.md` and `docs/{CHANGELOG,CURRENT_STATE,HANDOVER,NEXT_STEPS}.md`. No other paths were pending before the documentation commit.
- Local `main` remains at the PR #1 merge `f6a06fb7998298d635ba85738862c091235c526a` and the draft spec branch remains at `2b75300331dc23904ebfe1acc2c2349a101ae03c`. The changes are local.
- Final offline verification passed, including 63 frontend tests, frontend lint, typecheck and build, the Go suite, Gno lint, and four realm tests. Sprint 3's live Chromium Analyze/Explain used mock AI with registry disabled. Sprint 4A read-only Verify used the real local node. The Publish/Verify transaction roundtrip for this implementation remains unverified.
- Existing gnodev PID `790537` is listening on `127.0.0.1:26657`. The local signer account, operator credentials, and the API's loopback restriction must be confirmed before an authorized Publish. The node was left undisturbed.

## MVP Sprint 1 Continuation

The sprint began on `feature/mvp-backend-readiness`, based on synchronized `main` at `f6a06fb7998298d635ba85738862c091235c526a`. PR #2's product draft remains on `docs/shared-product-spec`. The Git snapshot above predates this sprint.

- **Working tree:** backend router, config, models, middleware, and Explain tests are modified tracked files. New files are the API router tests, Health and registry handler tests, and Publish authorization middleware. The README and affected progress docs record the backend changes. No frontend or Gno realm source changed.
- **Frontend continuation:** read the capability contract in `backend/README.md`, then inspect `backend/cmd/api/main.go` (`setupRouter`) and `backend/internal/middleware/publish_auth.go`. Bind API analyses to the originating endpoint and response instance header. Explain and Verify do not require the Publish operator token. Keep the token out of browser build and persistent settings.
- **Pending verification:** browser integration and live authenticated local publication remain pending. Operator token provisioning, shared authorization policy, and any public Testnet deployment require separate coordination. See `docs/CURRENT_STATE.md` for automated verification.

## MVP Sprint 2 Continuation

The frontend journey is wired in the same implementation commit as Sprint 1. Neither local `main` nor `docs/shared-product-spec` moved. See `docs/CURRENT_STATE.md` for offline checks.

- Inspect `frontend/src/lib/api-client.ts` and `frontend/src/lib/analysis-engine.ts` for runtime parsing, original API ID and endpoint, and the Analyze response instance header. `ReportActions.tsx` checks fresh capabilities before Explain or Publish. `RegistryLookup.tsx` validates canonical hashes and renders distinct found, missing, unavailable, and mismatched states. Tests are in `frontend/src/lib/__tests__/report-integration.test.tsx`.
- Sprint 3 verified the actual browser Analyze and Explain paths with mock AI, disabled registry, and strict browser mode. See `docs/CURRENT_STATE.md` for live evidence and negative cases. The temporary services were shut down and no application fix was needed.
- Next live stage requires separate authorization. Start or identify the controlled loopback gnodev node, confirm the loaded realm and read-only lookup, and provision signer and operator access separately before testing a confirmed local Publish. A transaction hash is a submission receipt. Compare the canonical hashes in the registry and record transaction confirmation separately.
- The local Testnet configuration label is not public Testnet evidence. Public Publish remains disabled in the frontend. Public authorization, public network verification, and deployment remain pending.

## 2. Historical Development Status

Core backend code, offline unit/handler tests (`MOCK_AI=true`), live Gemini API smoke tests (`MOCK_AI=false`, `gemini-3.5-flash-lite`), and a **local `gnodev` analyze -> publish -> verify roundtrip** all pass locally.

The Gno report registry is migrated to the installed **v1.8.1** toolchain, passes local `gno lint .` / `gno test . -v`, and has completed a **local-chain-only** `gnodev` publish + QEval verification. Public Testnet/Mainnet deployment (`Publish`/`Verify` against public RPC), Docker image build, and Fly.io deployment have **not** been executed.

## 3. Historical Migration Changes

- Migrated `backend/gno/report_registry/report_registry.gno` from the removed `std` package to v1.8.1 APIs:
  - `Publish(cur realm, ...)`, `cur.Previous().Address()`, built-in `address`, and `runtime.ChainHeight()`.
- Added `backend/gno/report_registry/report_registry_test.gno` covering publish/lookup, stored fields, caller identity, height, duplicate overwrite behavior, unknown lookup, and rendering.
- Added/retained local `backend/gno/report_registry/gnomod.toml` (`gno.land/r/dev/report_registry`, `gno = "0.9"`).
- **Verified a local-chain `gnodev` end-to-end roundtrip** through the running backend (`127.0.0.1:26657`): `POST /api/analyze` (`sample.gno`, `0.1.0`, `INFO`, `aiUsed: true`, 0 findings) -> `POST /api/registry/publish` (`200`, tx `4c58e594f832c8d9b5c2261ca0122582acbd9f57cdc6badc0ab5212d6580cd7c`, reportHash `896439057d4117dbd37bd92b8631811ec4044fc38dbf58ba81446979868e7ffc`, sourceHash `f938f43ee987bb6eceb695d9c00d9aa537e682a6998313c3fa9e09abebb08f6d`) -> `GET /api/registry/verify/:reportHash` (`200`, `found: true`, publisher `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh`, block `9`). This is **not** public Testnet/Mainnet.
- Reviewed publisher mnemonic handling. The current publisher recovers a key from `GNO_DEPLOYER_MNEMONIC` via `keys.NewInMemory()` and does not read `~/.config/gno`; a multiline-copy `.env` error caused the earlier failure and was resolved by correcting the formatting. Recommended keybase-based follow-up is recorded in `docs/DECISIONS.md` #10 (not implemented).
- Updated `docs/{CHANGELOG,CURRENT_STATE,DECISIONS,NEXT_STEPS,HANDOVER,PROJECT_CONTEXT}.md` and `backend/README.md` for the migration, local integration, and key-handling review.

## 4. Files Created/Modified in Repository

- `backend/.env.example`, `backend/.gitignore`, `backend/Dockerfile`, `backend/fly.toml`, `backend/Makefile`, `backend/README.md`, `backend/go.mod`, `backend/go.sum`
- `backend/cmd/api/main.go`
- `backend/internal/config/config.go`
- `backend/internal/models/models.go`
- `backend/internal/validator/validator.go`
- `backend/internal/middleware/{cors.go,logger.go,ratelimit.go}`
- `backend/internal/cache/{cache.go,cache_test.go}`
- `backend/internal/services/parser/{parser.go,parser_test.go}`
- `backend/internal/services/analyzer/{rules.go,analyzer.go,rules_test.go}`
- `backend/internal/services/ai/{prompt.go,validate.go,gemini.go,validate_test.go}`
- `backend/internal/services/registry/{client.go,publisher.go,publisher_test.go}`
- `backend/internal/handlers/{health.go,analyze.go,explain.go,registry.go,analyze_test.go,explain_test.go}`
- `backend/gno/report_registry/report_registry.gno`
- `backend/gno/report_registry/report_registry_test.gno`
- `backend/gno/report_registry/gnomod.toml`
- `backend/samples/{safe_counter.gno,vault.gno,pointer_leak.gno,malformed.gno}`
- `docs/{PROJECT_CONTEXT.md,CHANGELOG.md,CURRENT_STATE.md,NEXT_STEPS.md,DECISIONS.md,HANDOVER.md}`

## 5. Historical Feature Status

### Completed & Verified
- Project config & API contract models (`internal/config`, `internal/models`)
- Request validation & middleware (`internal/validator`, `internal/middleware`)
- Expirable LRU cache (`internal/cache`)
- Non-executing Gno AST parser (`internal/services/parser`)
- All 6 static rules `RG-001`..`RG-006` + orchestrator (`internal/services/analyzer`)
- Gemini client, prompt builder, strict JSON/AST/evidence validator, `MOCK_AI` mode, **and live `MOCK_AI=false` smoke tests with `gemini-3.5-flash-lite`** (`internal/services/ai`)
- Canonical report hashing, QEval struct parsing, `Publish`/`Verify` client logic (`internal/services/registry`)
- HTTP handlers (including `mergeFindings` deduplication) + router + graceful shutdown (`internal/handlers`, `cmd/api/main.go`)
- **Gno registry realm locally validated under v1.8.1** (`gno lint .` + `gno test . -v` pass; 4 tests)
- **Local `gnodev` end-to-end publish/verify roundtrip** (local chain only; tx/report/source hashes and block `9` recorded in Section 3)

### Pending / External Verification Required
- Docker image build and Fly.io deployment (`fly deploy`)
- Public Testnet and Mainnet deployment of `report_registry.gno` and live `ENABLE_REGISTRY=true` publish/verify roundtrip (and verifying active Testnet RPC URL since `https://rpc.testnet.gno.land/` returned `"unreachable"`)

## 6. Historical Bugs and Incident Records

- Frontend explain and registry UI wiring, sample trust/metrics, and UI network alignment remain open. See `docs/NEXT_STEPS.md`.
- Security note (`2026-12-13`): An earlier `source backend/.env` shell error exposed the previous local `GEMINI_API_KEY` in terminal output. Git tracking/diffs were audited clean (`backend/.env` remains ignored and untracked), and rotation was pending at that time. The project owner subsequently confirmed that the exposed key was revoked. This confirmation came from the owner and was not independently verified through Google AI Studio. A heuristic scan of the outgoing changes found no credential-pattern matches. Credential values must never be included in repository documentation or logs.
- Previously resolved issues:
  - `abci.ResponseQuery` in `gnolang/gno v1.1.0` embeds `ResponseBase`; struct literals must nest `Data` inside `ResponseBase`.
  - Earlier `go mod tidy` resolved `google.golang.org/api v0.247.0` instead of `v0.318.0` (which requires Go `>=1.26.0`) and keeps `go 1.24.0` working cleanly.
  - The registry contract's original `import "std"` failed under v1.8.1 because `gnovm/stdlibs/std` no longer exists; migrated to `chain/runtime`, built-in `address`, and `cur realm` (see DECISIONS #9).
  - The earlier local publish failure was caused by an incorrectly copied multiline `GNO_DEPLOYER_MNEMONIC` in `backend/.env`; correcting the `.env` formatting resolved it. Keep the mnemonic on a single line.
- **Open recommendation (not a runtime bug):** the publisher does not use the on-disk Gno keybase. Adding a `keys.NewKeyBaseFromDir` + `GNO_KEY_NAME`/`GNO_KEY_PASSWORD` path would avoid mnemonic duplication; see DECISIONS #10. Do not implement without approval.
- Host environment gaps:
  - `docker` CLI hits permission denied on `/var/run/docker.sock`.
  - `gno`, `gnokey`, and `gnodev` v1.8.1 are installed but only under `~/.gno/bin`; use `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`.
  - `flyctl` is not installed on this host.

## 7. Tests Performed & Results (`2026-12-13`)

Executed in `backend`:
- `MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...` -> **PASS** (`internal/cache` 0.106s, `internal/handlers` 0.050s, `internal/services/ai` 0.043s, `internal/services/analyzer` 0.037s, `internal/services/parser` 0.024s, `internal/services/registry` 0.037s)
- `GOTOOLCHAIN=local mise exec go@1.24.13 -- go vet ./...` -> **PASS** (exit 0)
- `GOTOOLCHAIN=local mise exec go@1.24.13 -- go build -o /tmp/realmguard-api-check ./cmd/api` -> **PASS** (exit 0)

Executed in `backend/gno/report_registry` with `PATH="$HOME/.gno/bin:$PATH" GNOROOT="$HOME/.gno/src"`:
- `gno lint .` -> **PASS** (exit 0)
- `gno test . -v` -> **PASS** (4 tests: `TestPublishAndGetReport`, `TestGetUnknownReport`, `TestPublishExistingHashOverwrites`, `TestRender`)

Local end-to-end integration against a running `gnodev` at `127.0.0.1:26657` (**local chain only**):
- `POST /api/analyze` (`sample.gno`) -> **`200`** (`0.1.0`, `INFO`, `aiUsed: true`, 0 findings)
- `POST /api/registry/publish` -> **`200`** (tx `4c58e594...6580cd7c`, reportHash `89643905...868e7ffc`, sourceHash `f938f43e...ebb08f6d`)
- `GET /api/registry/verify/:reportHash` -> **`200`** (`found: true`, publisher `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh`, `publishedAt: 9`)

Documentation review re-run after the edits in this session:
- `git diff --check` -> **PASS** (exit 0)
- `MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...` -> **PASS** (exit 0)
- `GOTOOLCHAIN=local mise exec go@1.24.13 -- go vet ./...` -> **PASS** (exit 0)
- `gno lint .` -> **PASS** (exit 0)
- `gno test . -v` -> **PASS** (exit 0; 4 tests)

## 8. Commands to Build, Run, and Test

From `frontend/` with installed dependencies and pinned pnpm 10.34.10, run `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:run`, and `pnpm run build`. All passed on the readiness diff. Run `git diff --check` and `git diff --check origin/main...HEAD` from the repository root. See `docs/CURRENT_STATE.md` for the exact offline dependency settings used for Go and Gno.

Start each command block below from the repository root. `go` is installed via `mise` (`go@1.24.13`), not on the default system `PATH` unless activated. Prefix commands with `GOTOOLCHAIN=local mise exec go@1.24.13 --` (or run `mise use -g go@1.24.13`).

```bash
cd backend

# Run offline test suite
MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 -v ./...

# Vet and build binary
GOTOOLCHAIN=local mise exec go@1.24.13 -- go vet ./...
GOTOOLCHAIN=local mise exec go@1.24.13 -- go build -o bin/realmguard-api ./cmd/api

# Run locally in mock AI mode
MOCK_AI=true GEMINI_API_KEY="" mise exec go@1.24.13 -- go run ./cmd/api

# Run locally with real Gemini (.env configured)
mise exec go@1.24.13 -- go run ./cmd/api
```

Gno v1.8.1 registry commands (from the registry package directory):

```bash
cd backend/gno/report_registry
export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="$HOME/.gno/src"

gno lint .
gno test . -v
```

Local `gnodev` backend configuration (example; inject the mnemonic as a secret, never commit or log it):

```bash
export GNO_NETWORK=testnet                 # configuration label only for a local chain
export GNO_TESTNET_RPC_URL=http://127.0.0.1:26657
export GNO_REALM_PATH=gno.land/r/dev/report_registry
export ENABLE_REGISTRY=true
export GNO_DEPLOYER_MNEMONIC="..."         # single line, space-separated
```

Then call `POST /api/analyze`, `POST /api/registry/publish`, and `GET /api/registry/verify/:reportHash`.

## 9. Exact Files for Next Agent to Inspect

1. `docs/PROJECT_CONTEXT.md`, `docs/CURRENT_STATE.md`, `docs/CHANGELOG.md`, `docs/DECISIONS.md`, `docs/NEXT_STEPS.md`, `docs/HANDOVER.md`
2. `backend/cmd/api/main.go` (`setupRouter`)
3. `backend/internal/services/ai/gemini.go` & `backend/internal/services/ai/validate.go` (when testing live Gemini `MOCK_AI=false`)
4. `backend/gno/report_registry/{report_registry.gno,report_registry_test.gno,gnomod.toml}` and `backend/internal/services/registry/publisher.go` (when testing local `gnodev` / Testnet / Mainnet publishing)
5. `frontend/src/lib/api-client.ts` (`assertAnalyzeResponse` and request error classification), `frontend/src/lib/analysis-engine.ts` (`runAnalysis`, `toAnalysisRecord`), `frontend/src/lib/fingerprint.ts`, and `frontend/src/components/analysis/ReportModal.tsx` for frontend review.
6. `backend/Dockerfile` & `backend/fly.toml` (for future Fly.io deployment)

## 10. Historical Next Task & Risks to Avoid

- **Exact next task:** Obtain explicit authorization for remote synchronization and check GitHub divergence before any push. Agree on the shared product specification, API contract, and ownership with both developers. Record the final browser verification separately before deployment.
- **Things to avoid:**
  - Do **not** describe the local `gnodev` tx (`4c58e594...`) as a public Gno Testnet/Mainnet transaction; it exists only on the local chain. `network: "testnet"` and the Gnoscan URL are configuration-derived labels.
  - Do **not** print, log, `source`, or commit `GNO_DEPLOYER_MNEMONIC` / `backend/.env`; keep the phrase on a single line and inject it as a secret.
  - Do **not** implement the keybase signing alternative (`docs/DECISIONS.md` #10) without explicit approval.
  - Do **not** revert `GEMINI_MODEL` back to `gemini-1.5-flash` or `gemini-2.5-flash` (both return `404` on `v1beta`).
  - Do **not** `source backend/.env` directly in bash (unquoted spaces in `.env` cause shell errors/secret leakage); let `godotenv` load `.env`.
  - Do **not** upgrade `google.golang.org/api` to `v0.318.0+` unless also upgrading `go.mod` and `Dockerfile` to Go 1.26+.
  - Do **not** loosen `ai/validate.go` (`DisallowUnknownFields`, AST line cross-check, or source evidence check) if Gemini returns extra fields — adjust `prompt.go` or model settings instead.
  - Do **not** execute submitted `.gno` code anywhere in `parser` or `analyzer`.
  - Do **not** replace `cur.Previous()` with `unsafe.PreviousRealm()` (stack-walking) or `unsafe.OriginCaller()` (`tx.origin` semantics) in `Publish`; that would change publisher identity.
  - Decision #11 supersedes the historical overwrite behavior. Preserve duplicate rejection.
  - Do **not** commit `.env` or real mnemonics/API keys.

## Sprint 4A Local Registry Readiness (2026-12-15)

The Sprint 1–3 baseline was preserved. Gno and gnokey report v1.8.1, and the installed gnodev build revision matches the installed source tree's v1.8.1 tag. Use `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`.

A fresh in-memory gnodev was left running at `http://127.0.0.1:26657` as PID `790537`. The observed chain ID is `realmguard-local`. The registry `gno.land/r/dev/report_registry` loaded at local genesis without using an existing keybase or signing or broadcasting a user transaction. Its Render query returned an empty registry. The historical report hash and another valid unknown hash returned zero-value records. The historical public publisher account was absent from the fresh chain.

The Go Verify handler and client were exercised in-process against the loopback node using a temporary test overlay with no signer or API listener. Both misses returned HTTP 200 with `found: false`, malformed hash returned 400, and missing realm or unreachable loopback RPC returned 502. The full offline Go suite, Gno lint, and four realm tests passed. No live found record or report/source hash match was available on this empty chain.

Neither Publish credential variable was present in the inherited environment. No environment file was read, and no registry-enabled API or frontend was started. Before a separately authorized Publish, establish a funded local signer and operator token through approved secret injection, and verify the API's actual loopback restriction. The stock API binds by port on all interfaces. Use a verified isolation mechanism or an approved bind-address change instead of exposing an enabled signer. Point the API to this RPC and realm, declare `GNO_CHAIN_ENVIRONMENT=local`, and confirm capability flags and frontend connectivity before submitting once. Record the resulting transaction and verify the canonical report and source hashes against this same local realm.

## Local API Bind Follow-up

The bind follow-up added an opt-in numeric loopback bind and focused config tests before the local signing run. See `backend/README.md` for `API_BIND_HOST=127.0.0.1` and how to verify the actual socket. The older wildcard-only limitation above describes Sprint 4A.

The original gnodev PID `790537` remained undisturbed. The historical publisher was unfunded on that original chain. The operator used a separate funded chain for the demo below.

## Local MVP Evidence and Git Handover

Local `main` includes bind-host implementation commit `2f203cda8360a2a1647d65da9cf0477ca8086c8e`. Its three files are `backend/cmd/api/main.go`, `backend/internal/config/config.go`, and `backend/internal/config/config_test.go`. The documentation follow-up contains the README and four tracking documents. This work remains local, based on the PR #3 merge `a696137279a1630201729793be9e425c2ea26c58`.

The operator completed a browser Publish and Verify in Mock AI mode. The disposable chain at `127.0.0.1:26667` independently returned the matching report and source hashes, publisher, risk `HIGH`, analyzer `0.1.0`, and block height `3`. Separate transaction RPC confirmed successful execution at block 3. See [the local receipt](CURRENT_STATE.md#verified-local-publish-and-registry-roundtrip) for all hashes and evidence boundaries. The original node at port 26657, disposable node, private API, and frontend were left undisturbed.

Go tests, vet, build, and Git whitespace checks passed. The next repository action is a bind-host and evidence PR after separate authorization. Public Testnet and Mainnet deployment and verification remain open.

## Security Overview Metrics Follow-up

Branch `feature/reactive-security-overview` starts from merged `main` at `0065b85d629e3c188713e98ae7426041d5ba2806`. `OverviewView` passes the existing AppProvider analyses to `MetricsGrid`. AppProvider replaces same-ID records and resets seeded history. The cards count completed Live API findings from retained session reports, with a separate informational count and no demo or sample contribution. Tests are in `frontend/src/components/dashboard/__tests__/metrics-grid.test.tsx`. All frontend checks passed, including 68 tests. This change does not alter the backend or registry.
