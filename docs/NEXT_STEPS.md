# Next Steps

## Immediate Next Task

1. Review the eight unstaged registry integration files against `origin/main` and the two Gno blobs against `66411155`. Obtain separate authorization before staging, committing or publishing the integration branch for review.
2. Agree with both developers on the shared product specification, ownership, and API contract for analyze, explain, health, and registry. Coordinate changes around response examples, error behavior, demo/live provenance, and the canonical registry report hash.
3. Complete deferred browser checks when authorized, including HTTP 413, enabled demo fallback, and the real Gemini mode. Mock Analyze/Explain, CORS, HTTP 422, and disabled Publish are recorded in `docs/CURRENT_STATE.md`.

## Outstanding Tasks (Prioritized)

1. **P1 — Remaining browser acceptance.** Analyze, Explain, and the operator-controlled local registry roundtrip have live evidence. Complete the deferred browser cases before making broader readiness claims.
2. **P1 — Trust and network presentation.** Confirm the runtime labels during the walkthrough. The dashboard lookup uses live registry data. Metrics count Live API findings from session history, and seeded reports remain labeled. The workspace network preference remains display-only.
3. **P1 — Docker and Fly.io.** Verify the image build and deploy with `ENABLE_REGISTRY=false` when authorized.
4. **P2 — Onyx.** Preserve [the verified public record](CURRENT_STATE.md#verified-public-onyx-registry-deployment) as a read-only lookup fixture. Public browser Publish remains disabled.
5. **P2 — Mainnet.** Approve deployer, publisher custody and recovery, confirm funding and namespace availability, then independently review the versioned artifact and limits. Obtain explicit separate approvals for simulation, signing, deployment and first publication.
6. **P3 — Backend test coverage.** Extend the existing health and registry handler tests as needed and add dedicated validation and rate-limit coverage.
7. **P3 — Registry policy.** Decision #11 resolves duplicate handling. Evaluate on-disk signing separately under decision #10.

## Known Blockers on Current Host

- `gno`, `gnokey`, and `gnodev` v1.8.1 are installed under `~/.gno/bin` but are not on the default `PATH`; commands need `PATH="$HOME/.gno/bin:$PATH"` and `GNOROOT="$HOME/.gno/src"`.
- `flyctl` is not installed locally (`which flyctl` not found).
- Current user lacks permission on `/var/run/docker.sock` (`permission denied`).
- Onyx deployment does not establish mainnet funding or account approval.
- Security note: During a `source backend/.env` attempt on `2026-12-13`, bash printed the prior local `GEMINI_API_KEY` in a shell error message. Tracked/untracked Git files and diffs were audited clean (`backend/.env` remains git-ignored); the project owner has since confirmed revocation of the exposed key. See the handover for the confirmation and scan scope. Never `source` `backend/.env` directly; let `godotenv` load it.
