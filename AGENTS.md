# RealmGuard AI Agent Protocol (`AGENTS.md`)

This repository (`realmguard`) must remain resumable by any AI coding agent without relying on prior conversation history. Every agent working in this codebase must follow this protocol strictly.

---

## 1. Mandatory Agent Onboarding

Before modifying any file, every new agent must:

1. Read this file (`AGENTS.md`) completely.
2. Read all six tracking documents in order:
   - `docs/PROJECT_CONTEXT.md`
   - `docs/CURRENT_STATE.md`
   - `docs/CHANGELOG.md`
   - `docs/DECISIONS.md`
   - `docs/NEXT_STEPS.md`
   - `docs/HANDOVER.md`
3. Inspect the Git state and working tree:
   - `git status`
   - `git log -n 5 --stat`
   - `git diff`
   - `git ls-files --others --exclude-standard` (to inspect untracked files)
4. Inspect the actual source files relevant to the current task to confirm the documentation matches the codebase.
   - If documentation conflicts with actual code, treat the **actual source code** as the source of truth and correct the documentation before proceeding.
5. Continue from the documented next task in `docs/NEXT_STEPS.md` and `docs/HANDOVER.md` rather than restarting or rewriting working code.

---

## 2. Git Discipline

- **Inspect before editing:** Run `git status` and `git ls-files --others --exclude-standard` before modifying files.
- **Review before reporting:** Inspect all changes with `git diff` and `git ls-files --others --exclude-standard` (plus `git status`) after editing.
- **No unauthorized commits/pushes/deploys:** Never run `git commit`, `git push`, tag pushes, `fly deploy`, or on-chain realm deployments without the user's explicit permission.
- **Preserve existing work:** Never overwrite, revert (`git checkout --`, `git reset --hard`), or discard existing files or uncommitted work unless explicitly instructed.
- **Secret hygiene:** Never stage or commit `.env`, `.env.*` (except `.env.example`), API keys, mnemonics, private keys, or generated binaries.

---

## 3. Documentation Discipline

Update the `docs/` files proportionally to the change—only update the documents affected by your work without unnecessarily rewriting all six files:

- **`docs/CHANGELOG.md`:** Append chronological entries recording files created/modified/deleted, features, bug fixes, dependency changes, and config updates. Never delete prior entries.
- **`docs/CURRENT_STATE.md`:** Keep synchronized with the actual codebase, explicitly separating verified/tested, partially implemented, untested, and broken functionality, plus exact test commands and outcomes.
- **`docs/NEXT_STEPS.md`:** Update whenever priorities, blockers, or progress change.
- **`docs/DECISIONS.md`:** Record significant technical/architectural choices, reasoning, alternatives, and constraints. Never silently reverse a recorded decision without documenting why.
- **`docs/PROJECT_CONTEXT.md`:** Keep overview, architecture, directory layout, and dependency list accurate.

---

## 4. Handover Discipline

Maintain `docs/HANDOVER.md` as a concise, self-contained continuation guide. Update it before ending a session with remaining work, when approaching context/usage limits, or whenever a handover is requested.

A complete handover must record:
- Current Git status and recent commit/diff summary, explicitly distinguishing:
  - **Committed changes** (already in `HEAD`)
  - **Modified tracked changes** (uncommitted diffs in working tree/index)
  - **Untracked files** (reported via `git ls-files --others --exclude-standard`)
  - **Untested changes** (modified or untracked work not yet verified by build/tests)
- Completed work vs. in-progress or pending work
- Known bugs, failed approaches, and environment blockers
- Exact files and functions the next agent should inspect
- Exact build, run, and test commands (including required environment prefixes such as `GOTOOLCHAIN=local mise exec go@1.24.13 --` if `go` is managed by `mise`)
- The immediate next task and specific risks to avoid

---

## 5. Accuracy & Verification Standards

- **Source of truth:** Treat actual source files and observed tool output as the sole source of truth.
- **No unverified claims:** Never claim a feature works unless it has been built and tested after the final edit. Never invent file paths, symbol names, or test outputs.
- **Explicit scope:** Always distinguish offline/mock verification (e.g., `MOCK_AI=true`, mocked Gno RPC) from live integration verification (real Gemini API, live Gno Testnet/Mainnet RPC, `gno test`/`gnodev`, Docker/Fly.io).
- **Do not overreach:** Do not refactor working code unnecessarily or add out-of-scope tooling.

---

## 6. Project-Specific Invariants (Do Not Break)

- **Static-only parsing:** Submitted `.gno` source code must **never** be executed (`backend/internal/services/parser/` and `backend/internal/services/analyzer/`).
- **AI grounding:** Preserve strict JSON decoding (`DisallowUnknownFields`), AST line cross-checking, and source-substring evidence validation in `backend/internal/services/ai/validate.go`.
- **Non-audit disclaimer:** Every `AnalyzeResponse` must include `models.DisclaimerText`.
- **Naming constraint:** Do not introduce a `"Gno"` prefix in project, module (`github.com/yourorg/realmguard/backend`), or realm paths.
- **Toolchain constraint:** `backend/go.mod` and `backend/Dockerfile` target Go `1.24`; do not upgrade `google.golang.org/api` to `v0.318.0+` without coordinating a Go toolchain upgrade.
