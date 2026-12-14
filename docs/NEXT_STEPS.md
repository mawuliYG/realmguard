# Next Steps

## Immediate Next Task

1. Request joint developer review of the integration branch before merging. The reviewed frontend commit `38b7a64a9421e971fde85c2aa0665f68895ba341` and its documentation follow-up are included in the branch. Check GitHub divergence again before integration.
2. Agree with both developers on the shared product specification, ownership, and API contract for analyze, explain, health, and registry. Coordinate changes around response examples, error behavior, demo/live provenance, and the canonical registry report hash.
3. Record browser verification for the final revision when authorized. A previous live analyze success was reported. Confirm success, CORS/preflight, 413 and 422 handling, and demo fallback eligibility with the configured origins.

## Outstanding Tasks (Prioritized)

1. **P1 — Frontend explain and registry flows.** Connect UI actions to the agreed contract. Publish using the analysis ID and verify using the canonical backend report hash.
2. **P1 — Trust and network presentation.** Use real health and registry data or label sample values. Align the UI network selector with server configuration.
3. **P1 — Docker and Fly.io.** Verify the image build and deploy with `ENABLE_REGISTRY=false` when authorized.
4. **P2 — Public Gno Testnet.** Confirm the active public RPC, obtain faucet funding, and deploy and verify the realm when authorized. The local `gnodev` roundtrip is already recorded.
5. **P2 — Mainnet.** Obtain approval for deployment and roundtrip verification after Testnet validation.
6. **P3 — Backend test coverage.** Add dedicated coverage for health, registry HTTP handlers, validation, and rate limiting as needed.
7. **P3 — Registry policy.** Decide duplicate-report semantics and whether to support an on-disk signing keybase. See `docs/DECISIONS.md` #9 and #10.

## Known Blockers on Current Host

- `gno`, `gnokey`, and `gnodev` v1.8.1 are installed under `~/.gno/bin` but are not on the default `PATH`; commands need `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`.
- `flyctl` is not installed locally (`which flyctl` not found).
- Current user lacks permission on `/var/run/docker.sock` (`permission denied`).
- A local `realmguard-local` signing key/mnemonic is configured for local `gnodev` publishing; public Testnet faucet funding and a public realm deployment are still pending.
- Security note: During a `source backend/.env` attempt on `2026-12-13`, bash printed the prior local `GEMINI_API_KEY` in a shell error message. Tracked/untracked Git files and diffs were audited clean (`backend/.env` remains git-ignored); the project owner has since confirmed revocation of the exposed key. See the handover for the confirmation and scan scope. Never `source` `backend/.env` directly; let `godotenv` load it.
