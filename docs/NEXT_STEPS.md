# Next Steps

## Immediate Next Task

Verify the Docker container build and deploy the backend publicly to Fly.io with `ENABLE_REGISTRY=false` and `GEMINI_MODEL=gemini-3.5-flash-lite` (Spec Build Order Step 7). The local Gno registry analyze -> publish -> verify roundtrip is complete.

## Outstanding Tasks (Prioritized)

1. **P1 — Review & commit pending work (with user permission)**
   - Includes the Gno v1.8.1 registry migration, local contract tests, the local `gnodev` integration documentation, and the publisher key-handling review.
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
