# Next Steps

## Immediate Next Task

1. **Local live frontend/backend integration and CORS verification** (highest priority): run backend + frontend together, confirm browser analyze flow works against real `/api/analyze` (contract/metadata mapping, 413 errors, demo-vs-live labeling), and verify CORS/preflight with configured origins.
2. **Frontend registry publish/verify integration**: add publish call/UI flow and real verify wiring using backend report hashes; replace hardcoded TrustPanel/mock attestation data with real registry/health state.
3. Continue backend deployment priority after integration confidence: verify Docker build and deploy backend to Fly.io with `ENABLE_REGISTRY=false` and `GEMINI_MODEL=gemini-3.5-flash-lite` (Spec Build Order Step 7).

## Outstanding Tasks (Prioritized)

1. **P1 — Local live frontend/backend integration and CORS verification**
   - Validate real browser flow end-to-end (analyze success/error/413), CORS for local/dev origins, and that demo fallback does not mask live integration failures unintentionally.
2. **P1 — Registry publish/verify frontend integration**
   - Implement publish action + verify wiring against backend registry endpoints; use backend canonical `reportHash`/`sourceHash`/tx/network fields (not local demo fingerprint semantics).
3. **P1 — Replace mock TrustPanel/metrics with real data or explicit sample labeling**
   - Remove hardcoded trust attestation values; connect to real health/verify/analysis state as appropriate.
4. **P1 — Connect frontend network selection to backend/registry reality**
   - Current network selector is UI-only/local state; make it reflect server-configured network or pass/align it explicitly (design decision required).
5. **P1 — Review & commit pending work (with user permission)**
   - Includes frontend P0 integration fixes + tests, Gno v1.8.1 registry migration/tests/docs, and local `gnodev` integration/key-handling review docs.
2. **P1 — Verify Docker build & deploy to Fly.io (`ENABLE_REGISTRY=false`)**
   - Fix Docker socket permissions or build via Fly remote builder (`fly deploy`).
   - Run `fly launch --no-deploy`, `fly secrets set GEMINI_API_KEY=...`, `fly deploy`, and verify `GET https://<app>.fly.dev/api/health` and `POST /api/analyze`.
3. **P2 — Deploy Gno registry realm to public Testnet**
   - The local `gnodev` publish + `GetReport`/`QEval` roundtrip is complete (local chain only; see `docs/CURRENT_STATE.md`).
   - Note: `https://rpc.testnet.gno.land/` reported `"unreachable"` during local `/api/health`; confirm the current active public Testnet RPC endpoint from Gno docs.
   - Fund a public Testnet account via `https://faucet.gno.land`, deploy `report_registry.gno`, and record the `addpkg` tx hash.
   - Set `ENABLE_REGISTRY=true`, `GNO_NETWORK=testnet`, the public RPC URL, `GNO_REALM_PATH`, and `GNO_DEPLOYER_MNEMONIC`; verify `POST /api/registry/publish` and `GET /api/registry/verify/:reportHash` on public Testnet.
4. **P2 — Deploy registry realm to Mainnet (`gnoland-1`)**
   - Deploy identical realm to `https://rpc.gno.land/`, switch `GNO_NETWORK=mainnet`, update `GNO_REALM_PATH`, re-verify roundtrip, and record tx hash.
5. **P3 — Optional test coverage expansion**
   - Add `httptest` unit tests for `handlers/health.go` and `handlers/registry.go`, plus unit tests for `internal/validator` and `internal/middleware/ratelimit.go`.
6. **P3 — Decide duplicate-report policy**
   - The migrated registry still overwrites an existing report hash. Decide whether to reject duplicates or require an explicit update path once the on-chain product policy is settled.
7. **P3 — Publisher keybase signing option**
   - Evaluate replacing/augmenting `GNO_DEPLOYER_MNEMONIC` in-memory recovery with `keys.NewKeyBaseFromDir` + `GNO_KEY_NAME`/`GNO_KEY_PASSWORD` so self-hosted deployments can reuse the existing `~/.config/gno` keybase. Recommendation and trade-offs are in `docs/DECISIONS.md` #10; no implementation without approval.

## Known Blockers on Current Host

- `gno`, `gnokey`, and `gnodev` v1.8.1 are installed under `~/.gno/bin` but are not on the default `PATH`; commands need `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`.
- `flyctl` is not installed locally (`which flyctl` not found).
- Current user lacks permission on `/var/run/docker.sock` (`permission denied`).
- A local `realmguard-local` signing key/mnemonic is configured for local `gnodev` publishing; public Testnet faucet funding and a public realm deployment are still pending.
- Security note: During a `source backend/.env` attempt on `2026-12-13`, bash printed the prior local `GEMINI_API_KEY` in a shell error message. Tracked/untracked Git files and diffs were audited clean (`backend/.env` remains git-ignored); the key is being rotated and the rotated key should be used for Fly.io secrets. Never `source` `backend/.env` directly; let `godotenv` load it.
