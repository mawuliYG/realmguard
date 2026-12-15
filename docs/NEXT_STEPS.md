# Next Steps

## Immediate Next Task

1. Continue from implementation commit `c5cbad514bc19572581a2fba78680a1d78246b14` after separate authorization. The local realm and read-only missing-record and error paths were checked in Sprint 4A. Confirm a funded local signer, securely provision operator credentials, and verify a loopback-restricted API listener before one explicit local Publish. Check transaction confirmation separately and compare both canonical hashes in Verify. The live Chromium Analyze and Explain walkthrough used mock AI with registry disabled. Keep public-chain deployment and verification separate.
2. Agree with both developers on the shared product specification, ownership, and API contract for analyze, explain, health, and registry. Coordinate changes around response examples, error behavior, demo/live provenance, and the canonical registry report hash.
3. Complete deferred browser checks when authorized, including HTTP 413, enabled demo fallback, and the real Gemini mode. Mock Analyze/Explain, CORS, HTTP 422, and disabled Publish are recorded in `docs/CURRENT_STATE.md`.

## Outstanding Tasks (Prioritized)

1. **P1 — Live Explain and registry acceptance.** Sprint 2 wired the UI with mocked verification. Exercise cache expiry and local operator authorization in the browser before the demo.
2. **P1 — Trust and network presentation.** Confirm the runtime labels during the walkthrough. The dashboard lookup uses live registry data, and sample metrics and seeded reports are labeled. The workspace network preference remains display-only.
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
