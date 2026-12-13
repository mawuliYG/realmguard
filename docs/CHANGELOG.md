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
