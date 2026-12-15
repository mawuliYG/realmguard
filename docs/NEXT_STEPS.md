# Next Steps

## Immediate Next Task

1. After separate authorization, prepare the final PR for the bind-host implementation `2f203cda8360a2a1647d65da9cf0477ca8086c8e` and its documentation. Include the operator-reported Mock AI browser roundtrip and the separately verified registry and transaction evidence from [the local receipt](CURRENT_STATE.md#verified-local-publish-and-registry-roundtrip). Public Testnet and Mainnet deployment and verification remain open.
2. Agree with both developers on the shared product specification, ownership, and API contract for analyze, explain, health, and registry. Coordinate changes around response examples, error behavior, demo/live provenance, and the canonical registry report hash.
3. Complete deferred browser checks when authorized, including HTTP 413, enabled demo fallback, and the real Gemini mode. Mock Analyze/Explain, CORS, HTTP 422, and disabled Publish are recorded in `docs/CURRENT_STATE.md`.

## Outstanding Tasks (Prioritized)

1. **P1 — Remaining browser acceptance.** Analyze, Explain, and the operator-controlled local registry roundtrip have live evidence. Complete the deferred browser cases before making broader readiness claims.
2. **P1 — Trust and network presentation.** Confirm the runtime labels during the walkthrough. The dashboard lookup uses live registry data. Metrics count Live API findings from session history, and seeded reports remain labeled. The workspace network preference remains display-only.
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
