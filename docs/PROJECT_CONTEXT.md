# Project Context

## Overview

- **Product:** RealmGuard — AI-Powered Gno Smart Contract Explainer and Security Analysis Tool.
- **Scope in this repository:** Backend HTTP API (`backend/`), merged frontend app (`frontend/`, React + TypeScript), and project tracking docs (`docs/`).
- **Module Path:** `github.com/yourorg/realmguard/backend` (avoids any `"Gno"` prefix per hackathon constraints).

## Current Frontend/Backend Contract Notes (P0)

- The frontend contract fix is in local commit `38b7a64a9421e971fde85c2aa0665f68895ba341`. The backend `POST /api/analyze` response is the source of truth (actual `backend/internal/models/models.go`): `id`, `summary`, `riskLevel`, `functions`, `findings`, `metadata.{analyzerVersion,parserErrors,aiUsed,timestamp}`, `disclaimer`.
- Frontend uses a strict adapter/validation layer to map backend fields into UI records (`id -> id`, `riskLevel -> riskLevel`, `metadata.timestamp -> createdAt/metadata.timestamp`) while preserving backend metadata/analyzer version and AI/parser metadata. The backend does not return top-level `filename`/analyzer version or metadata count fields; the UI preserves the user-supplied filename and does not invent missing backend metadata.
- Frontend validation uses fixed defaults of 102400 UTF-8 bytes and 5000 lines. The browser also counts bare CR as a separator. Go counts LF and applies its configured source limits and a separate JSON request body cap.
- Report fingerprints shown in the UI identify browser payloads. They use Web Crypto SHA-256 where available and an explicitly labeled 32-bit FNV-1a checksum otherwise. The registry's canonical SHA-256 report and source hashes are computed by the backend and returned by publish.
- A configured endpoint can fall back to demo on a connection failure, a client timeout, or HTTP 502/503/504 when the setting is enabled. Input rejection, invalid API data, and local report-processing failures surface as errors.

## Objectives

1. Parse submitted `.gno` smart contracts safely using official `gnolang/gno` AST tooling without executing contract code.
2. Run deterministic static security checks (`RG-001` through `RG-006`) over the parsed AST and source.
3. Enrich static findings with Google Gemini AI explanations and interactive follow-up Q&A (`POST /api/explain`), strictly validating AI JSON responses against AST line numbers and source substrings, with graceful fallback to static-only analysis on AI errors.
4. Optionally publish canonicalized SHA-256 report fingerprints and source hashes to an on-chain Gno `report_registry` realm and verify them via Gno RPC (`POST /api/registry/publish`, `GET /api/registry/verify/:reportHash`), supporting both Testnet and Mainnet (`gnoland-1`) via `GNO_NETWORK`.
5. Include the mandatory non-audit disclaimer on every `AnalyzeResponse`.

## Architecture

```text
React/Vite Frontend (frontend/)
        | HTTP/JSON (/api/*)
        v
RealmGuard Backend (cmd/api/main.go, Gin)
  |-- Middleware: gin.Recovery -> CORS -> RequestID -> Logger -> BodySizeLimit -> RateLimit
  |-- GET  /api/health                      -> handlers/health.go (registry + ai health probes)
  |-- POST /api/analyze                     -> handlers/analyze.go
  |     |-- validator.ValidateAnalyzeInput  -> size & line limits
  |     |-- parser.Parse                    -> gnolang/gno AST extraction (no execution)
  |     |-- analyzer.Run                    -> rules RG-001..RG-006 + ComputeRiskLevel
  |     |-- ai.Client.Explain               -> Gemini JSON + ValidateAndFilter (fallback on error)
  |     +-- cache.Cache.Put                 -> expirable in-memory LRU keyed by UUIDv4
  |-- POST /api/explain                     -> handlers/explain.go (cache lookup + ai.Client.Answer)
  +-- Optional (ENABLE_REGISTRY=true):
        |-- POST /api/registry/publish      -> handlers/registry.go -> registry.Client.Publish
        +-- GET  /api/registry/verify/:hash -> handlers/registry.go -> registry.Client.Verify
```

## Directory Layout

- `backend/cmd/api/main.go`: Server entrypoint, middleware wiring, conditional registry route registration, graceful shutdown (10s drain).
- `backend/internal/config/config.go`: Environment variable loading, defaults, and validation.
- `backend/internal/models/models.go`: API request/response structs, `AnalyzerVersion` (`0.1.0`), and `DisclaimerText`.
- `backend/internal/validator/validator.go`: Byte/line limits and required field validation.
- `backend/internal/middleware/`: `cors.go`, `logger.go` (`RequestID`, `Logger`, `BodySizeLimit`), `ratelimit.go` (per-IP token bucket).
- `backend/internal/cache/`: Thread-safe expirable LRU cache (`cache.go`, `cache_test.go`).
- `backend/internal/services/parser/`: `gnolang/gno` AST parser wrapper (`parser.go`, `parser_test.go`).
- `backend/internal/services/analyzer/`: Static rule engine (`rules.go`, `analyzer.go`, `rules_test.go`).
- `backend/internal/services/ai/`: Gemini integration, prompt templates, strict validator, and `MOCK_AI` mode (`gemini.go`, `prompt.go`, `validate.go`, `validate_test.go`).
- `backend/internal/services/registry/`: Gno RPC client, report canonicalization/hashing, `Publish` (mnemonic-recovered in-memory key) and `Verify` (`client.go`, `publisher.go`, `publisher_test.go`).
- `backend/internal/handlers/`: HTTP handlers and httptest suites (`health.go`, `analyze.go`, `explain.go`, `registry.go`, `analyze_test.go`, `explain_test.go`).
- `backend/gno/report_registry/`: On-chain Gno registry realm (`report_registry.gno`), local `gnomod.toml`, and Gno contract tests (`report_registry_test.gno`).
- `backend/samples/`: Sample `.gno` contracts (`safe_counter.gno`, `vault.gno`, `pointer_leak.gno`, `malformed.gno`).
- `backend/`: `.env.example`, `.gitignore`, `Dockerfile`, `fly.toml`, `Makefile`, `go.mod`, `go.sum`, `README.md`.
- `docs/`: Persistent project tracking and handover documentation.

## Technologies & Key Dependencies (`backend/go.mod`)

- Go `1.24.0` (verified locally with `go1.24.13` and `GOTOOLCHAIN=local`)
- `github.com/gin-gonic/gin v1.10.0` — HTTP router
- `github.com/gnolang/gno v1.1.0` — Gno AST parser (`gnovm/pkg/parser`, `gnovm/pkg/gnolang`), `gnoclient`, TM2 RPC client, keybase/crypto
- `github.com/google/generative-ai-go v0.20.1` & `google.golang.org/api v0.247.0` — Gemini API client
- `github.com/go-playground/validator/v10 v10.20.0` — AI JSON schema validation
- `github.com/hashicorp/golang-lru/v2 v2.0.7` — Expirable in-memory LRU cache
- `github.com/rs/cors v1.11.1` — CORS middleware
- `golang.org/x/time v0.12.0` — Per-IP token bucket rate limiting
- `github.com/google/uuid v1.6.0` — UUIDv4 analysis & request IDs
- `github.com/joho/godotenv v1.5.1` — `.env` loading in development
- `github.com/stretchr/testify v1.11.1` — Test assertions

The backend Go module remains on `gnolang/gno v1.1.0` (Go 1.24). The `backend/gno/report_registry/` realm is separately validated with the installed `gno`/`gnokey`/`gnodev` v1.8.1 toolchain (`~/.gno/bin`, `GNOROOT=~/.gno/src`).

**Integration status:** The historical analyze → publish → verify roundtrip ran on local `gnodev` (`127.0.0.1:26657`). `GNO_NETWORK=testnet` selected the RPC configuration for that run. The transaction stayed on the local chain. The backend’s `v1.1.0` client worked with the local `v1.8.1` chain in this run. Broader cross-version compatibility remains unverified.

The [public Onyx deployment](CURRENT_STATE.md#verified-public-onyx-registry-deployment) was verified separately. The operator used Gno command-line tooling to publish the locally generated report’s hashes and metadata. Independent lookups retrieved the record through the public RPC and the RealmGuard Go API. Public browser publishing remains unverified. Mainnet deployment is pending.

The publisher recovers its signing key from `GNO_DEPLOYER_MNEMONIC` in memory; an on-disk keybase option is a documented follow-up in `DECISIONS.md` #10.
