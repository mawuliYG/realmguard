# Next Steps

## Immediate Next Task

Verify the Docker container build and deploy the backend publicly to Fly.io with `ENABLE_REGISTRY=false` and `GEMINI_MODEL=gemini-3.5-flash-lite` (Spec Build Order Step 7).

## Outstanding Tasks (Prioritized)

1. **P1 — Review & commit `AGENTS.md` + `gemini-3.5-flash-lite` / deduplication updates (with user permission)**
2. **P1 — Verify Docker build & deploy to Fly.io (`ENABLE_REGISTRY=false`)**
   - Fix Docker socket permissions or build via Fly remote builder (`fly deploy`).
   - Run `fly launch --no-deploy`, `fly secrets set GEMINI_API_KEY=...`, `fly deploy`, and verify `GET https://<app>.fly.dev/api/health` and `POST /api/analyze`.
3. **P2 — Verify Testnet RPC URL & deploy Gno registry realm to Testnet**
   - Note: `https://rpc.testnet.gno.land/` reported `"unreachable"` during local `/api/health`; confirm current active Testnet RPC endpoint from Gno docs.
   - Install `gno` / `gnodev` locally, run `gno test ./...` under `backend/gno/report_registry/`, fund Testnet account via `https://faucet.gno.land`, and deploy `report_registry.gno`.
   - Set `ENABLE_REGISTRY=true`, `GNO_NETWORK=testnet`, `GNO_REALM_PATH`, and `GNO_DEPLOYER_MNEMONIC`; verify `POST /api/registry/publish` and `GET /api/registry/verify/:reportHash` roundtrip.
4. **P2 — Deploy registry realm to Mainnet (`gnoland-1`)**
   - Deploy identical realm to `https://rpc.gno.land/`, switch `GNO_NETWORK=mainnet`, update `GNO_REALM_PATH`, re-verify roundtrip, and record tx hash.
5. **P3 — Optional test coverage expansion**
   - Add `httptest` unit tests for `handlers/health.go` and `handlers/registry.go`, plus unit tests for `internal/validator` and `internal/middleware/ratelimit.go`.

## Known Blockers on Current Host

- `gno` and `gnodev` binaries are not installed on the local machine (`which gno` not found).
- `flyctl` is not installed locally (`which flyctl` not found).
- Current user lacks permission on `/var/run/docker.sock` (`permission denied`).
- No `GNO_DEPLOYER_MNEMONIC` is configured yet (not required until `ENABLE_REGISTRY=true`).
- Security note: During a `source backend/.env` attempt on `2026-12-13`, bash printed the prior local `GEMINI_API_KEY` in a shell error message. Tracked/untracked Git files and diffs were audited clean (`backend/.env` remains git-ignored); the key is being rotated and the rotated key should be used for Fly.io secrets.
