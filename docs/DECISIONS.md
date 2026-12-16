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

## 9. Gno v1.8.1 Registry Migration & Duplicate-Publish Semantics

- **Decision:** Migrate `report_registry.gno` to a crossing `Publish(cur realm, ...)` function, derive the publisher from `cur.Previous().Address()`, use the built-in `address` type, and record `runtime.ChainHeight()` from `chain/runtime`.
- **Reasoning:** v1.8.1 removed `gnovm/stdlibs/std`, so `std.Address`, `std.PrevRealm()`, and `std.GetHeight()` no longer resolve. Gno's own v1.8.1 guidance says a crossing function receives a runtime-validated `cur` and should use `cur.Previous()` for caller identity. `unsafe.PreviousRealm()` stack-walks and can identify an outer realm, while `unsafe.OriginCaller()` is `tx.origin`-style and would change publisher semantics when another realm is the immediate caller.
- **MsgCall compatibility:** v1.8.1 `VMKeeper.Call` rejects non-crossing functions and synthesizes the `cur` argument; the Go client still sends only the four public string arguments. `GetReport` remains non-crossing and therefore works as a plain `vm/qeval` expression.
- **Historical duplicate-publication policy (superseded by decision #11):** The migration retained direct map assignment because no immutability policy had been agreed. `TestPublishExistingHashOverwrites` documented how a later publication could replace the original publisher, height and metadata. The hardened registry rejects duplicate report hashes and preserves the original record.
- **Local module config:** `backend/gno/report_registry/gnomod.toml` (`gno.land/r/dev/report_registry`, `gno = "0.9"`) supports local lint/test; the deployed realm path remains controlled by `GNO_REALM_PATH` and the actual `addpkg` transaction.

## 10. Publisher Key Handling: In-Memory Mnemonic (Current) vs. On-Disk Keybase (Recommended Follow-up)

- **Current behavior (reviewed, not changed in this task):** `registry.Client.Publish` recovers a secp256k1 key from `GNO_DEPLOYER_MNEMONIC` with `keys.NewInMemory().CreateAccount(publisherKeyName, mnemonic, "", "", 0, 0)` and signs through `gnoclient.SignerFromKeybase`. It does **not** read the on-disk `~/.config/gno` keybase used by `gnokey`/`gnodev`.
- **Verified details:** `gnokey` resolves its home through `gnoenv.HomeDir()` (`GNOHOME`, else deprecated `GNO_HOME`, else `os.UserConfigDir()/gno`) and opens `keys.NewKeyBaseFromDir(home)` -> `<home>/data/keys.db` (goleveldb). On this host the live keybase is `~/.config/gno/data/keys.db`. A local `realmguard-local` key was recovered with the Gno CLI, and the same phrase was recovered with `godotenv` + `keys.NewInMemory().CreateAccount`. The earlier publish failure was an incorrectly copied multiline mnemonic; correcting the `.env` formatting resolved it.
- **Why keep the mnemonic path for now:** it works in ephemeral containers and Fly.io where no `~/.config/gno` exists, is injectable through `fly secrets` / environment variables, and uses APIs already present in `gnolang/gno v1.1.0`. No dependency or toolchain change is required.
- **Safer long-term options (recommendation only; not implemented):**
  1. **On-disk keybase (preferred for self-hosted/local):** add `GNO_KEYBASE_DIR` (default `gnoenv.HomeDir()`), `GNO_KEY_NAME`, and `GNO_KEY_PASSWORD`; open with `keys.NewKeyBaseFromDir` and sign through `gnoclient.SignerFromKeybase`. This avoids duplicating the mnemonic into the service and can keep the key encrypted at rest when a key password is set. `gnoenv` and `keys.NewKeyBaseFromDir` already exist in `gnolang/gno v1.1.0`, and `goleveldb` is already linked through the `keys` package, so no new module is needed.
  2. **Signer-source abstraction:** a small `Signer` factory selecting `keybase` vs `mnemonic` via an explicit mode (e.g. `GNO_SIGNER_MODE`), so environments without a persistent keybase can still use an environment-injected mnemonic.
  3. **Keep mnemonic as an explicit alternative** rather than the only path, guarded by config validation and documentation.
- **Caveats:** the disk keybase is a LevelDB directory that must be mounted/provisioned in containers; the key password must be supplied as a secret (never in logs or command arguments). `keys.NewKeyBaseFromDir` creates the directory if missing (`os.EnsureDir`), which may be undesirable for read-only deployments. No hardware/KMS signer is assumed or verified for v1.1.0.
- **Concurrency:** goleveldb acquires an exclusive database lock. If the backend opens the same `keys.db` as another process, such as `gnokey`, `gnodev`, or another backend instance, concurrent access may fail.
- **Cross-version compatibility (source inspection, not runtime-tested):** the backend's Gno dependency is `v1.1.0`, while the installed Gno CLI/chain toolchain is `v1.8.1`. The core `tm2/pkg/crypto/keys` implementation is byte-identical between those versions, whereas the `v1.8.1` `SignerFromKeybase` has additional `Master` functionality that is absent from `v1.1.0`. Reading a keybase created by `v1.8.1` using the `v1.1.0` backend is therefore inferred to be compatible from the identical core key-storage implementation, but it has not been runtime-tested. This remains a proposal, not an implemented feature.
- **Secret hygiene:** `GNO_DEPLOYER_MNEMONIC` must never appear in logs, command arguments, source code, documentation, or committed `.env` files. `config.Load` only trims the value, and `cmd/api/main.go` logs only port/network/registry/AI flags. `bip39` errors are generic (`invalid mnemonic`) and do not echo the phrase, but publish errors are logged via `WARN`, so future changes must keep phrase-bearing errors out of wrapped error strings.

## 11. Fixed Direct-User Publisher and Immutable Reports

- **Decision:** Supersede the duplicate-write policy in #9. Authenticate the immediate direct user via `cur.Previous()` against one publisher fixed at deployment. Reject unconfigured, relayed and user-run calls. Reject duplicate report hashes before mutation.
- **Reasoning:** Transaction origin could authorize an intermediary. Overwrites would allow later calls to replace original metadata and height. Validate metadata before insertion and retain the six-field read interface.
- **Trade-off:** There is no mutable administrator or publisher rotation. A lost or compromised signer requires a new versioned realm and explicit consumer migration. The publisher remains responsible for the accuracy of attestations.
