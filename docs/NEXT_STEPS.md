# Next Steps

## Immediate Next Task

Verify the backend live with a real `GEMINI_API_KEY` and prepare Docker / Fly.io deployment with `ENABLE_REGISTRY=false` first (matching Section 19 Build Order Step 7).

## Outstanding Tasks (Prioritized)

1. **P1 — Smoke-test live Gemini integration (`MOCK_AI=false`)**
   - Create `backend/.env` from `backend/.env.example` with a real `GEMINI_API_KEY`.
   - Start `go run ./cmd/api` and test `GET /api/health`, `POST /api/analyze` (against `samples/vault.gno`, `samples/safe_counter.gno`, `samples/pointer_leak.gno`), and `POST /api/explain`.
   - Confirm `gemini-1.5-flash` (or configured `GEMINI_MODEL`) returns strict JSON accepted by `ai.ValidateAndFilter`.
2. **P1 — Verify Docker build & deploy to Fly.io (`ENABLE_REGISTRY=false`)**
   - Fix Docker socket permissions or build in CI/Fly remote builder (`fly deploy`).
   - Run `fly launch --no-deploy`, `fly secrets set GEMINI_API_KEY=...`, `fly deploy`, and verify `GET https://<app>.fly.dev/api/health` and `POST /api/analyze`.
3. **P2 — Test & deploy Gno registry realm to Testnet**
   - Install `gno` / `gnodev` locally, add unit tests (`report_registry_test.gno` if needed), and run `gno test ./...` under `backend/gno/report_registry/`.
   - Fund Testnet account via `https://faucet.gno.land` and deploy `report_registry.gno`.
   - Set `ENABLE_REGISTRY=true`, `GNO_NETWORK=testnet`, `GNO_REALM_PATH`, and `GNO_DEPLOYER_MNEMONIC`; verify `POST /api/registry/publish` and `GET /api/registry/verify/:reportHash` roundtrip.
4. **P2 — Deploy registry realm to Mainnet (`gnoland-1`)**
   - Deploy identical realm to `https://rpc.gno.land/`, switch `GNO_NETWORK=mainnet`, update `GNO_REALM_PATH`, re-verify roundtrip, and record tx hash.
5. **P3 — Optional test coverage expansion**
   - Add `httptest` unit tests for `handlers/health.go` and `handlers/registry.go`, plus unit tests for `internal/validator` and `internal/middleware/ratelimit.go`.

## Known Blockers on Current Host

- `gno` and `gnodev` binaries are not installed on the local machine (`which gno` not found).
- `flyctl` is not installed locally (`which flyctl` not found).
- Current user lacks permission on `/var/run/docker.sock` (`permission denied`).
- No `GEMINI_API_KEY` or `GNO_DEPLOYER_MNEMONIC` is present in the environment.
