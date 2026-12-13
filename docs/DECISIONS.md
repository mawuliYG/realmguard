# Technical & Architectural Decisions

## 1. Go Toolchain & `gnolang/gno` Version Pinning (`v1.1.0` on Go `1.24`)

- **Decision:** Pinned `github.com/gnolang/gno` to `v1.1.0` and set `go 1.24.0` in `backend/go.mod` and `FROM golang:1.24-alpine` in `backend/Dockerfile`.
- **Reasoning:** The specification placeholder (`v0.0.0-2024XXXX` / `go 1.22`) needed a concrete released version. `gnolang/gno v1.8.1` (latest) requires `go 1.25.9`, whereas `v1.1.0` is a stable release targeting `go 1.24.0` and works cleanly with `go@1.24.13` installed via `mise` (`GOTOOLCHAIN=local`).
- **Alternatives considered:** Using `v1.8.1` with Go 1.25/1.26; avoided unless needed so Dockerfile and local Go 1.24 remain aligned.
- **Reversibility:** Changing `gnolang/gno` version may alter `abci.ResponseQuery`, `gnoclient`, or `gnolang.Machine` APIs and requires re-testing `parser` and `registry`.

## 2. Upgraded `generative-ai-go` (`v0.20.1`) & `google.golang.org/api` (`v0.247.0`)

- **Decision:** Accepted `go mod tidy` resolution to `github.com/google/generative-ai-go v0.20.1` and `google.golang.org/api v0.247.0` (compatible with `go 1.24.0`).
- **Reasoning:** `v0.15.0` had transitive constraint conflicts with `google.golang.org/api v0.180.0` (and latest `v0.318.0` triggers Go 1.26 upgrade). `v0.20.1` + `v0.247.0` resolve cleanly under Go 1.24.
- **Note:** Do not run `go get -u` carelessly on `google.golang.org/api`, as `v0.318.0` requires Go `>= 1.26.0`.

## 3. Dual-Pass Non-Executing Gno AST Parsing (`parser.go`)

- **Decision:** Parse submitted source with `gnolang/gno/gnovm/pkg/parser.ParseFile` for exact Go/Gno AST offsets and also run `(&gnolang.Machine{}).ParseFile` (`Go2Gno`) for Gno-specific AST validation, never executing any VM machine steps.
- **Reasoning:** Preserves exact line/column numbers (`scanner.ErrorList`) and source byte slicing while enforcing Gno language syntax rules safely.

## 4. Excluding Local-Only Variables from `FunctionAST.Mutates` (`parser.go`)

- **Decision:** `extractMutations` collects local variable names (parameters, named returns, `:=` definitions, `range` vars, local `var` specs) and excludes assignments to local-only variables from `Mutates`.
- **Reasoning:** Without this, read-only functions that accumulate local variables (e.g., `out := ""; out += ...` in `Render`) would appear to mutate state and trigger false `RG-001` ("Missing Caller Check") findings. Unrecognized identifiers not declared locally are still recorded in `Mutates` so snippet-only tests work.

## 5. Graceful Registry Isolation (`ENABLE_REGISTRY`)

- **Decision:** Gate `/api/registry/publish` and `/api/registry/verify/:reportHash` behind `ENABLE_REGISTRY` (default `false`), while still initializing `registry.Client` (without requiring a mnemonic) so `GET /api/health` can always report live `gnoRpc` status.
- **Reasoning:** Allows deploying and verifying the core analysis/AI workflow on Fly.io immediately without blocking on on-chain realm deployment or deployer keys.

## 6. AI Output Grounding & Fallback (`services/ai`, `handlers/analyze.go`)

- **Decision:** Decode Gemini JSON with `DisallowUnknownFields()`, validate required fields via `validator/v10`, drop any AI finding whose `Line` is not in the AST function start lines or static finding lines or whose `Evidence` is not a substring of `source`, and fall back to static-only analysis (`aiUsed=false`, HTTP `200`) on any AI failure.
- **Reasoning:** Prevents hallucinated line numbers or fabricated code excerpts from reaching the user and keeps `/api/analyze` resilient when Gemini is slow or unreachable.

## 7. Documentation Directory Location (`realmguard/docs/`)

- **Decision:** Placed persistent tracking files under `realmguard/docs/` rather than `realmguard/backend/docs/`.
- **Reasoning:** Keeps `realmguard/backend/` strictly aligned with the exact repository layout specified in Section 1 of the backend specification while documenting the whole project.

## 8. Default `GEMINI_MODEL` (`gemini-3.5-flash-lite`) & Finding Deduplication

- **Decision:** Updated default `GEMINI_MODEL` from `gemini-1.5-flash` to `gemini-3.5-flash-lite` and added `mergeFindings` in `backend/internal/handlers/analyze.go`.
- **Reasoning:** Live Gemini `v1beta` `generateContent` requests returned HTTP `404` for both `gemini-1.5-flash` and `gemini-2.5-flash` (explicitly recommending `models/gemini-3.5-flash-lite`), and `gemini-3.5-flash-lite` returned echoed static finding IDs (`source: "both"`) that previously caused duplicate findings when appended blindly.
- **Reversibility:** `GEMINI_MODEL` remains configurable via environment variable; `mergeFindings` preserves distinct AI findings while folding `"both"` entries cleanly into existing static findings.
