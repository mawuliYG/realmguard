# Changelog

All notable changes to the RealmGuard repository are recorded chronologically here.

## 2026-12-12

### Initial Backend Scaffold & Core Services
- **Created** `backend/` scaffold:
  - `backend/.env.example`, `backend/.gitignore`, `backend/Makefile`, `backend/fly.toml`, `backend/Dockerfile` (`golang:1.24-alpine` builder + `alpine:latest` runtime).
  - `backend/go.mod` and `backend/go.sum` initialized for `github.com/yourorg/realmguard/backend` on Go `1.24.0`.
  - `backend/internal/models/models.go`: Defined API contract structs (`AnalyzeRequest`, `AnalyzeResponse`, `FunctionInfo`, `Finding`, `Metadata`, `ExplainRequest`, `ExplainResponse`, `HealthResponse`, `PublishRequest`, `PublishResponse`, `VerifyResponse`, `ErrorResponse`) and constants (`AnalyzerVersion`, `DisclaimerText`).
  - `backend/internal/config/config.go`: Implemented `Load`, `Validate`, and `ActiveRPCURL` supporting `MOCK_AI`, `ENABLE_REGISTRY`, and `GNO_NETWORK=testnet|mainnet`.
  - `backend/internal/validator/validator.go`: Added `ValidateAnalyzeInput` enforcing non-empty `filename`/`sourceCode`, `MAX_SOURCE_BYTES`, and `MAX_SOURCE_LINES`.
  - `backend/internal/middleware/{cors.go,ratelimit.go,logger.go}`: Implemented origin-restricted CORS, per-IP token bucket rate limiting (`429`), `X-Request-ID` propagation, body-less Gin request logging, and `BodySizeLimit` (`http.MaxBytesReader`).
  - `backend/samples/{safe_counter.gno,vault.gno,pointer_leak.gno,malformed.gno}`: Added 4 test/demo Gno contracts.
  - `backend/gno/report_registry/report_registry.gno`: Created on-chain Gno registry realm (`Publish`, `GetReport`, `Render`).
- **Implemented** `backend/internal/services/parser/{parser.go,parser_test.go}`:
  - Parses Gno source via `gnolang/gno/gnovm/pkg/parser` and validates translation with `(&gnolang.Machine{}).ParseFile` without executing code.
  - Extracts package name, imports, global vars, function line bounds, normalized callees, and non-local mutations.
- **Implemented** `backend/internal/cache/{cache.go,cache_test.go}`:
  - Added thread-safe expirable LRU cache wrapping `golang-lru/v2/expirable`.
- **Implemented** `backend/internal/services/analyzer/{rules.go,analyzer.go,rules_test.go}`:
  - Implemented static rules `RG-001` through `RG-006`, deterministic sorting/ID assignment (`Run`), and `ComputeRiskLevel`.
- **Implemented** `backend/internal/services/ai/{prompt.go,validate.go,gemini.go,validate_test.go}`:
  - Added Gemini API client, prompt builders with `<SOURCE_CODE>` / `<AST_FUNCTIONS>` / `<FINDINGS>` untrusted delimiters, strict `DisallowUnknownFields` + `validator/v10` + AST line/source-evidence validation, and `MOCK_AI` mode.
  - Note: `go mod tidy` resolved `github.com/google/generative-ai-go v0.20.1` and `google.golang.org/api v0.247.0` (upgraded from initial placeholder versions `v0.15.0`/`v0.180.0` in `go.mod`).
- **Implemented** `backend/internal/services/registry/{client.go,publisher.go,publisher_test.go}`:
  - Added Gno RPC client wrapper, deterministic report canonicalization (`CanonicalizeReport`), SHA-256 hashing (`ComputeHashes`), `Publish` (`vm.MsgCall`), `Verify` (`vm/qeval` + `parseQEvalReport`), and network explorer URLs.

## 2026-12-13

### Registry Test Fix, HTTP Handlers, Server Wiring, README, and Docs
- **Modified** `backend/internal/services/registry/publisher_test.go`:
  - Fixed `abci.ResponseQuery` struct literal in `TestVerifyRejectsNonHexReportHash` to nest `Data` inside `ResponseBase: abci.ResponseBase{Data: ...}` for `gnolang/gno v1.1.0`.
- **Created** `backend/internal/handlers/{health.go,analyze.go,explain.go,registry.go}` and `backend/internal/handlers/{analyze_test.go,explain_test.go}`:
  - Wired full `/api/analyze` pipeline (validation -> parse -> static analyzer -> AI with static fallback -> cache -> response with disclaimer), `/api/explain`, `/api/health`, and `/api/registry/{publish,verify/:reportHash}`.
- **Modified** `backend/cmd/api/main.go`:
  - Replaced initial health-only stub with full router, middleware chain, conditional registry endpoints (`ENABLE_REGISTRY`), and SIGINT/SIGTERM graceful shutdown (`10s` drain).
- **Formatted** `backend/internal/config/config.go` and `backend/internal/services/analyzer/rules.go` with `gofmt -w`.
- **Created** `backend/README.md`: Documented architecture, API contract, env vars, local dev, testing, Docker, Fly.io, on-chain realm deployment, limitations, and hackathon compliance.
- **Created** `docs/{PROJECT_CONTEXT.md,CHANGELOG.md,CURRENT_STATE.md,NEXT_STEPS.md,DECISIONS.md,HANDOVER.md}` to establish persistent project tracking.

### Git Repository Initialization
- **Created** root `.gitignore` (excludes `.env*` except `.env.example`, keys/credentials, test/coverage outputs, frontend `node_modules/`/`dist/`, and editor/OS artifacts without duplicating `backend/.gitignore`).
- **Initialized** Git repository at `/home/ygmawuli/Work/realmguard` (`Initial commit: RealmGuard project baseline`, `9688150`).

### Agent Protocol & Live Gemini API Verification (`MOCK_AI=false`)
- **Created** root `AGENTS.md` establishing onboarding, Git, proportional documentation, handover, accuracy, and project-invariant rules (untracked, not yet committed).
- **Modified** `backend/internal/config/config.go`, `backend/internal/services/ai/gemini.go`, `backend/.env.example`, and `backend/README.md`:
  - Updated default `GEMINI_MODEL` from `gemini-1.5-flash` to `gemini-3.5-flash-lite` after live `v1beta` API calls returned HTTP `404` for `gemini-1.5-flash` and `gemini-2.5-flash`.
- **Modified** `backend/internal/services/ai/prompt.go`, `backend/internal/handlers/analyze.go`, and `backend/internal/handlers/analyze_test.go`:
  - Strengthened `BuildExplainPrompt` to avoid echoing static findings verbatim.
  - Added `mergeFindings`, `findingLocKey`, and `mergeFindingPair` in `analyze.go` to prevent duplicate finding IDs when Gemini returns `"source": "both"` entries matching static findings.
  - Added `TestAnalyzeHandler_MergesDuplicateAIFindings` in `analyze_test.go`.
- **Verified** live Gemini API (`MOCK_AI=false`, `ENABLE_REGISTRY=false`) across `GET /api/health`, `POST /api/analyze` (`vault.gno`, `pointer_leak.gno`, `safe_counter.gno`, `malformed.gno`), and `POST /api/explain`.
- **Security Audit & Key Rotation:** Confirmed `backend/.env` remains git-ignored and untracked, and verified zero secrets in tracked files, `AGENTS.md`, or `git diff` after an accidental shell error output during live testing; local API key rotated/being replaced cleanly in `backend/.env`.

### Gno v1.8.1 Report Registry Migration & Local Validation
- **Migrated** `backend/gno/report_registry/report_registry.gno` from the removed `std` package to the v1.8.1 chain runtime:
  - `std.Address` -> built-in `address`.
  - `std.PrevRealm().Addr()` -> `cur.Previous().Address()` with a crossing `Publish(cur realm, ...)` signature.
  - `std.GetHeight()` -> `runtime.ChainHeight()` from `chain/runtime`.
  - Preserved the existing `Report` fields, report-hash lookup, map overwrite behavior, and `Render` output shape.
- **Created** `backend/gno/report_registry/report_registry_test.gno`: Gno `_test.gno` coverage for publish/lookup, stored fields, immediate-caller publisher identity, chain height, duplicate-hash overwrite behavior, unknown-hash lookup, and rendering.
- **Validated locally** with `gno v1.8.1` / `gnokey v1.8.1` / `gnodev v1.8.1`:
  - `gno lint .` -> PASS.
  - `gno test . -v` -> PASS (4 tests).
  - Not deployed; no Testnet/Mainnet transactions were submitted.
- **Reviewed** `backend/internal/services/registry/`: the Go `Publish` `MsgCall` still supplies four string args (the runtime injects `cur realm`), and `GetReport` remains a non-crossing QEval target. No backend code change was required.

### Local Gno Registry End-to-End Integration (`gnodev`, Local Chain Only)
- **Verified** the full analyze -> publish -> verify path against a **locally running `gnodev`** node reached at `127.0.0.1:26657`. This was **not** a public Gno Testnet or Mainnet deployment.
  - `POST /api/analyze` on an ad-hoc `sample.gno` -> analyzer `0.1.0`, risk classification `INFO`, `aiUsed: true` (Gemini assistance enabled), zero findings.
  - `POST /api/registry/publish` -> HTTP `200 OK`; tx hash `4c58e594f832c8d9b5c2261ca0122582acbd9f57cdc6badc0ab5212d6580cd7c`, report hash `896439057d4117dbd37bd92b8631811ec4044fc38dbf58ba81446979868e7ffc`, source hash `f938f43ee987bb6eceb695d9c00d9aa537e682a6998313c3fa9e09abebb08f6d`.
  - `GET /api/registry/verify/:reportHash` -> HTTP `200 OK`, `found: true`, analyzer `0.1.0`, risk `INFO`, publisher `g1f6tur72z0ee2f879s0490gta7ywj6evh9lchjh`, `publishedAt: 9`.
  - Flow: source -> static analysis/Gemini -> report -> canonical JSON + SHA-256 hashes -> Go publisher -> Gno `report_registry` realm -> QEval verification.
- **Clarified** that the response's `network: "testnet"` and constructed `https://gnoscan.io/tx/...?chainId=testnet` URL are derived from `GNO_NETWORK=testnet`; the local `gnodev` transaction does not exist on public Gno Testnet and will not appear on Gnoscan.
- **Reviewed** publisher mnemonic handling (`backend/internal/services/registry/{client.go,publisher.go}`, `backend/internal/config/config.go`, `backend/.env.example`, `backend/README.md`): `Publish` recovers the signing key from `GNO_DEPLOYER_MNEMONIC` through `keys.NewInMemory()` and does not read the on-disk `~/.config/gno` keybase. A local `realmguard-local` key was recovered with the Gno CLI, and the same phrase was recovered with `godotenv` + `keys.NewInMemory().CreateAccount`. The earlier publish failure was an incorrectly copied multiline mnemonic; correcting the `.env` formatting resolved it.
- **Documented** the keybase-based alternative and trade-offs in `docs/DECISIONS.md` #10. No signing architecture was changed in this task.
- **Updated** `docs/{CURRENT_STATE,CHANGELOG,DECISIONS,NEXT_STEPS,HANDOVER,PROJECT_CONTEXT}.md` and `backend/README.md` to record the local integration and key-handling review.

## 2026-12-14

### Frontend/Backend P0 Integration Fixes (Committed in 562ad96) + Contract Correction (Uncommitted)
- **Modified** `frontend/src/types/index.ts`: added raw backend analyze contract types (`ApiAnalyzeResponse` / `ApiAnalyzeMetadata`) mirroring the actual backend analyze contract (`backend/internal/models/models.go`: `id`, `riskLevel`, `summary`, `functions`, `findings`, `metadata.{analyzerVersion,parserErrors,aiUsed,timestamp}`, `disclaimer`) while keeping normalized `AnalysisRecord` fields for the UI.
- **Modified** `frontend/src/lib/api-client.ts`: replaced loose analyze-response assertion with strict backend-contract validation for fields the backend actually provides (required fields, nested finding/function/metadata checks, required disclaimer string) and clear 502 validation errors; preserved backend metadata/analyzer version through the adapter path.
- **Modified** `frontend/src/lib/analysis-engine.ts`: added explicit `toAnalysisRecord()` adapter mapping backend `id`->`id`, `riskLevel`->`riskLevel`, `metadata.timestamp`->`createdAt`/`metadata.timestamp`, preserved backend analyzer/AI/parser metadata, preserved user-supplied filename (backend omits top-level filename), and made demo fallback notices explicit that result is not a live backend result.
- **Modified** `frontend/src/constants/analysis.ts`, `frontend/src/lib/format.ts`, `frontend/src/hooks/useAnalysisForm.ts`, `frontend/src/components/ui/UploadDropzone.tsx`, `frontend/src/components/dashboard/AnalysisWorkspace.tsx`, `frontend/src/components/views/DocumentationView.tsx`, `frontend/src/data/mock-data.ts`: centralized frontend source limits to backend defaults (100 KB / 5000 lines), enforced UTF-8 byte-size + line-count validation before submit/upload, surfaced backend 413 errors clearly, and kept demo analyzer labeling separate from live backend analyzer versions.
- **Added/Updated** `frontend/src/lib/__tests__/analysis-contract.test.ts`: Vitest coverage for actual backend response mapping, missing-field rejection, invalid risk level, malformed metadata, live-vs-demo distinction, byte/line limit enforcement, multibyte UTF-8 byte counting, and 413 handling.
- **Modified** `frontend/src/test/setup.ts`: added a scoped localStorage fallback for test setup because Node 26 exposes a broken global `localStorage` accessor when `--localstorage-file` is not provided (jsdom environment still configured); no app behavior changed.
- **Earlier frontend verification (2026-12-14, 10-test suite):** using pinned `pnpm@10.34.10` (`npx pnpm@10.34.10 ...`) with `pnpm install --frozen-lockfile` (no `package.json`/lockfile changes), `pnpm run lint` PASS, `pnpm run typecheck` PASS, `pnpm run test:run` PASS (1 file, 10 tests passed), `pnpm run build` PASS, and `git diff --check` PASS. Live frontend<->backend integration/CORS was **not** verified in this session after the contract correction.

### Frontend Analyze Commit-Readiness Fixes

Frontend implementation and tests committed locally as `38b7a64a9421e971fde85c2aa0665f68895ba341`.

- Corrected the wire types and adapter to mirror Go's analyze response. Preserved the submitted filename, server timestamp and metadata, and disclaimer.
- Updated `frontend/src/lib/api-client.ts` and `frontend/src/lib/analysis-engine.ts` so configured API mode can fall back only on connection failures, request deadlines, or HTTP 502/503/504, and only when enabled. Backend input errors, contract errors, and local report processing errors propagate.
- Updated `frontend/src/lib/fingerprint.ts`, `frontend/src/types/index.ts`, and `frontend/src/components/analysis/ReportModal.tsx` to display browser fingerprints with their algorithm. Web Crypto produces SHA-256. Where it is unavailable, the browser uses an explicitly labeled non-cryptographic FNV-1a 32-bit checksum. Registry hashes come from the backend publication response.
- Expanded `frontend/src/lib/__tests__/analysis-contract.test.ts` and added `frontend/src/lib/__tests__/fingerprint.test.tsx`. Synchronized current-state, handover, context, and next-step docs.
- **Automated verification of the committed frontend diff (2026-12-14):** cached pnpm 10.34.10 ran `lint`, `typecheck`, `test:run` (28 passing tests, two files), and `build` successfully with installed dependencies. Offline Go tests, Gno lint, four Gno realm tests, and both Git whitespace checks passed. The earlier browser success was reported during handoff. This session did not exercise live browser/CORS behavior, public chain endpoints, or deployment.

### Credential Incident Follow-up

- The project owner confirmed revocation of the Gemini API key exposed in the 2026-12-13 terminal incident. This was owner confirmation without independent verification through Google AI Studio. The prior redacted heuristic scan found no credential-pattern matches in the outgoing changes. Credential values must never be included in repository documentation or logs.


### MVP Sprint 1 Backend Readiness

- Added a read-only capability snapshot and an Analyze instance header without changing existing response bodies. Updated backend router, models, configuration, and CORS.
- Added fail-closed bearer authorization for registry publication and removed query strings from request logs. Preserved read-only Verify, Analyze, Explain, and the registry signer implementation.
- Added focused router, health, registry, and Explain tests using in-process requests and test doubles. Documented the exact contract in `backend/README.md`.

### MVP Sprint 2 Frontend Integration

- Added runtime checks for capabilities, Publish receipts, and Verify responses. Analyze records capture the original API URL, instance header, and analysis ID.
- Added Explain and explicit operator-confirmed local Publish in the report. The operator token is used only in the confirmed Publish request. Indeterminate submission outcomes stay visible in session history without automatic retries.
- Added report-associated registry lookups and standalone verification. Removed the dashboard's static attestation, labeled sample metrics and history, and removed the page header's unsupported network connection indicator.
- Added mocked report integration tests plus an Analyze provenance regression test. No backend application or realm changes were made in Sprint 2.

### MVP Integration and Local Registry Readiness

- Committed the Sprint 1 and 2 application and test changes locally as `c5cbad514bc19572581a2fba78680a1d78246b14`. The commit contains 28 backend and frontend files. This documentation follow-up covers the API README and four tracking docs.
- Final offline verification passed with 63 frontend tests, frontend lint, typecheck and build, the offline Go suite, Gno lint, and four realm tests.
- Live Chromium Analyze and Explain passed in mock AI mode with registry routes disabled. Sprint 4A separately verified read-only lookup against a fresh local realm. An enabled-signer Publish/Verify roundtrip remains pending. No public Testnet or Mainnet deployment was performed.

### Local Publish Listener Readiness

- Added `API_BIND_HOST` validation, address construction tests, and actual socket address logging. Unset keeps the deployment bind behavior. Declared local signing configurations require a numeric loopback bind address.
- Confirmed the loopback registry is still loaded. The historical publisher account is absent and operator credential presence was not confirmed in the inherited environment. No Publish or signing was attempted.

### Verified Local Browser Registry Roundtrip

- Committed configurable API binding and the focused config tests as `2f203cda8360a2a1647d65da9cf0477ca8086c8e`.
- Recorded one operator-reported browser Publish and Verify in Mock AI mode on `realmguard-funded-demo`. Read-only registry and transaction RPC independently confirmed the metadata and successful execution at block 3. See [the local receipt](CURRENT_STATE.md#verified-local-publish-and-registry-roundtrip). Public Testnet and Mainnet deployment and verification remain open.
- Final offline Go tests, vet and build passed, along with Git whitespace checks.

### Reactive Security Overview Metrics

- The four severity cards now count individual findings in the current browser session's completed Live API history. Demo and seeded sample records are excluded. Informational findings have a separate count.
- Added frontend coverage for empty and populated sessions, report replacement, reset, navigation, and informational findings. Lint, typecheck, build, and all 68 frontend tests passed.

## 2026-12-16

### Hardened registry integration (local, uncommitted)

- Imported `backend/gno/report_registry/{report_registry.gno,report_registry_test.gno}` unchanged from `66411155ce20d505daf1cfac8aa0623b67e18b0b`. Restricted publication to a fixed direct user, rejected duplicate hashes and malformed metadata, and bounded rendering to one lookup. The default publisher remains empty.
- Reconciled `backend/README.md` and `docs/{CURRENT_STATE,DECISIONS,HANDOVER,NEXT_STEPS}.md` with [prior Onyx evidence](CURRENT_STATE.md#verified-public-onyx-registry-deployment) from `8af3dd46`. Preserved PR #5. Gno v1.8.1 lint, six realm tests and four focused Go packages passed offline. No deployment occurred during integration.
