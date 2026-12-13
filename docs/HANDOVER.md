# Agent Handover Document

## 1. Project Overview

**RealmGuard** is an AI-powered Gno smart contract explainer and static security analysis service for the Gnome Tavern Hackathon (Gno.land). The backend (`realmguard/backend/`) is a Go HTTP API built with Gin, `gnolang/gno` AST tooling, Google Gemini API, an expirable in-memory LRU cache, and an optional Gno.land on-chain report registry (`report_registry.gno`).

- **Workspace root:** `/home/ygmawuli/Work/realmguard`
- **Backend root:** `/home/ygmawuli/Work/realmguard/backend`
- **Docs root:** `/home/ygmawuli/Work/realmguard/docs`
- **Git status:** `master` at commit `9688150` (`Initial commit: RealmGuard project baseline`), with uncommitted modifications and untracked `AGENTS.md` (and git-ignored `backend/.env`):
  - **Committed (`9688150`):** Full backend baseline (47 files).
  - **Modified tracked (uncommitted):** `backend/.env.example`, `backend/README.md`, `backend/internal/config/config.go`, `backend/internal/handlers/{analyze.go,analyze_test.go}`, `backend/internal/services/ai/{gemini.go,prompt.go}`, `docs/{CHANGELOG.md,CURRENT_STATE.md,DECISIONS.md,HANDOVER.md,NEXT_STEPS.md}`.
  - **Untracked (`git ls-files --others --exclude-standard`):** `AGENTS.md` (and git-ignored `backend/.env` locally).
  - **Untested against live infra:** Docker image build, Fly.io deploy, and live Gno Testnet/Mainnet realm tests/calls.

## 2. Current Development Status

Core backend code, offline unit/handler tests (`MOCK_AI=true`), **and live Gemini API smoke tests (`MOCK_AI=false`, `gemini-3.5-flash-lite`)** all pass locally.

On-chain Gno realm testing/deployment (`gno test`, `gnodev`, Testnet/Mainnet `Publish`/`Verify`), Docker image build, and Fly.io deployment have **not** been executed yet.

## 3. Most Recent Changes

- Created root `AGENTS.md` (untracked) and git-ignored `backend/.env`.
- Updated default `GEMINI_MODEL` to `gemini-3.5-flash-lite` (`config.go`, `gemini.go`, `.env.example`, `README.md`, `.env`) after live Gemini API rejected `gemini-1.5-flash` and `gemini-2.5-flash` with `404`.
- Added `mergeFindings` in `backend/internal/handlers/analyze.go`, deduplication prompt guidance in `prompt.go`, and `TestAnalyzeHandler_MergesDuplicateAIFindings` in `analyze_test.go`.
- Verified live `/api/health`, `/api/analyze`, and `/api/explain` against `gemini-3.5-flash-lite`.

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
- `backend/samples/{safe_counter.gno,vault.gno,pointer_leak.gno,malformed.gno}`
- `docs/{PROJECT_CONTEXT.md,CHANGELOG.md,CURRENT_STATE.md,NEXT_STEPS.md,DECISIONS.md,HANDOVER.md}`

## 5. Features Completed vs. In Progress

### Completed & Verified
- Project config & API contract models (`internal/config`, `internal/models`)
- Request validation & middleware (`internal/validator`, `internal/middleware`)
- Expirable LRU cache (`internal/cache`)
- Non-executing Gno AST parser (`internal/services/parser`)
- All 6 static rules `RG-001`..`RG-006` + orchestrator (`internal/services/analyzer`)
- Gemini client, prompt builder, strict JSON/AST/evidence validator, `MOCK_AI` mode, **and live `MOCK_AI=false` smoke tests with `gemini-3.5-flash-lite`** (`internal/services/ai`)
- Canonical report hashing, QEval struct parsing, `Publish`/`Verify` client logic (`internal/services/registry`)
- HTTP handlers (including `mergeFindings` deduplication) + router + graceful shutdown (`internal/handlers`, `cmd/api/main.go`)

### Pending / External Verification Required
- Docker image build and Fly.io deployment (`fly deploy`)
- Local `gno test` / `gnodev` verification of `gno/report_registry/report_registry.gno`
- Testnet and Mainnet deployment of `report_registry.gno` and live `ENABLE_REGISTRY=true` publish/verify roundtrip (and verifying active Testnet RPC URL since `https://rpc.testnet.gno.land/` returned `"unreachable"`)

## 6. Outstanding Bugs & Errors Encountered

- **No open bugs in tested code.**
- Security note (`2026-12-13`): An earlier `source backend/.env` shell error exposed the previous local `GEMINI_API_KEY` in terminal output. Git tracking/diffs were audited clean (`backend/.env` remains ignored and untracked), and the key is being rotated.
- Previously resolved issues:
  - `abci.ResponseQuery` in `gnolang/gno v1.1.0` embeds `ResponseBase`; struct literals must nest `Data` inside `ResponseBase`.
  - Earlier `go mod tidy` resolved `google.golang.org/api v0.247.0` instead of `v0.318.0` (which requires Go `>=1.26.0`) and keeps `go 1.24.0` working cleanly.
- Host environment gaps:
  - `docker` CLI hits permission denied on `/var/run/docker.sock`.
  - `gno`, `gnodev`, and `flyctl` are not installed on this host.

## 7. Tests Performed & Results (`2026-12-13`)

Executed in `/home/ygmawuli/Work/realmguard/backend`:
- `MOCK_AI=true GOTOOLCHAIN=local mise exec go@1.24.13 -- go test -count=1 ./...` -> **PASS** (`internal/cache` 0.106s, `internal/handlers` 0.050s, `internal/services/ai` 0.043s, `internal/services/analyzer` 0.037s, `internal/services/parser` 0.024s, `internal/services/registry` 0.037s)
- `GOTOOLCHAIN=local mise exec go@1.24.13 -- go vet ./...` -> **PASS** (exit 0)
- `GOTOOLCHAIN=local mise exec go@1.24.13 -- go build -o /tmp/realmguard-api-check ./cmd/api` -> **PASS** (exit 0)

## 8. Commands to Build, Run, and Test

Note: `go` is installed via `mise` (`go@1.24.13`), not on the default system `PATH` unless activated. Prefix commands with `GOTOOLCHAIN=local mise exec go@1.24.13 --` (or run `mise use -g go@1.24.13`).

```bash
cd /home/ygmawuli/Work/realmguard/backend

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

## 9. Exact Files for Next Agent to Inspect

1. `docs/PROJECT_CONTEXT.md`, `docs/CURRENT_STATE.md`, `docs/CHANGELOG.md`, `docs/DECISIONS.md`, `docs/NEXT_STEPS.md`, `docs/HANDOVER.md`
2. `backend/cmd/api/main.go` (`setupRouter`)
3. `backend/internal/services/ai/gemini.go` & `backend/internal/services/ai/validate.go` (when testing live Gemini `MOCK_AI=false`)
4. `backend/internal/services/registry/publisher.go` & `backend/gno/report_registry/report_registry.gno` (when testing Testnet/Mainnet publishing)
5. `backend/Dockerfile` & `backend/fly.toml` (for Fly.io deployment)

## 10. Exact Next Task & Risks to Avoid

- **Exact next task:** Review/commit `AGENTS.md` and the `gemini-3.5-flash-lite` + `mergeFindings` updates (with user approval), build/deploy to Fly.io with `ENABLE_REGISTRY=false`, and verify public `/api/health` and `/api/analyze`.
- **Things to avoid:**
  - Do **not** revert `GEMINI_MODEL` back to `gemini-1.5-flash` or `gemini-2.5-flash` (both return `404` on `v1beta`).
  - Do **not** `source backend/.env` directly in bash (unquoted spaces in `.env` cause shell errors/secret leakage); let `godotenv` load `.env`.
  - Do **not** upgrade `google.golang.org/api` to `v0.318.0+` unless also upgrading `go.mod` and `Dockerfile` to Go 1.26+.
  - Do **not** loosen `ai/validate.go` (`DisallowUnknownFields`, AST line cross-check, or source evidence check) if Gemini returns extra fields — adjust `prompt.go` or model settings instead.
  - Do **not** execute submitted `.gno` code anywhere in `parser` or `analyzer`.
  - Do **not** commit `.env` or real mnemonics/API keys.
