# RealmGuard Product Specification

**Status** | Draft pending agreement by both developers

**Source baseline** | `main` at `f6a06fb7998298d635ba85738862c091235c526a` after PR #1

Sections A through E describe the intended journey and the current implementation. Sections F through H propose the MVP scope, ownership, and release criteria. Passing tests and earlier live demonstrations are recorded separately.

## A. Product vision

RealmGuard helps Gno contract authors, reviewers, and hackathon teams triage security concerns before deployment. A developer submits source, receives static findings with line references and optional AI explanations, and can investigate the findings through follow-up questions. The Gno registry lets a team publish and look up a fingerprint of a specific report.

The analyzer reviews a submitted source file without executing it. Its heuristic rules can miss issues and flag benign code. Gemini can help explain findings, but its answers still require developer review. RealmGuard provides AI-assisted code understanding and security review. It does not provide a formal audit, certify contract safety, or establish that a deployment matches the reviewed source.

## B. Core user journey

Acceptance criteria describe the intended complete workflow, including stages that currently lack frontend controls.

| Stage | Expected behavior | Error or unavailable state | Acceptance criterion |
|---|---|---|---|
| 1. Submit Gno source | Paste source or upload one readable `.gno` file. Preserve the upload filename and use a default filename for pasted source. Any entered realm path is display context. | Reject a missing file, unsupported extension, unreadable file, blank content, or source exceeding the browser limits. Keep the input available for correction. | Paste and upload both reach Analyze with the intended filename and source. Invalid selections show a specific error and do not send a request. |
| 2. Analyze contract | Send source to the configured API, show pending state, and open the report on success. The backend parses without execution, applies static rules, and can enrich the result with Gemini. | Surface input, size, parse, rate limit, and response-contract errors. A failed AI enrichment can still produce a static API report. When available and enabled, browser demo fallback visibly identifies the reason and the demo result. | Valid Gno produces an API report from the running backend. Malformed Gno produces a visible parse error. Neither input rejection nor malformed API data creates a completed demo report. |
| 3. Review findings and risk | Display overall risk, summary, source locations, findings, evidence, recommendations, confidence, functions, provenance, and the disclaimer. An empty findings list is a valid result. | Explain unavailable metadata and empty lists. Refuse malformed API records before rendering. Do not imply that low risk or no findings guarantees safety. | On a fixture with known findings, the report matches the backend risk, severity, evidence, line numbers, analyzer version, and submitted filename. A clean fixture shows an empty state. |
| 4. Ask a follow-up question | Send a nonblank question with the API analysis ID. Show the answer in the context of the current report. Label the configured provider mode in the MVP. | Preserve the question on failure. Explain that an expired or evicted analysis requires reanalysis. Show an AI-unavailable state when the provider fails. Standalone demo, fallback demo, and seeded sample reports cannot use this action. | Ask a question about a known finding and render the answer. An unknown or expired ID yields a reanalysis prompt, and AI unavailability yields a retryable error. The API and client helper exist. The UI interaction remains to be built. |
| 5. Publish canonical report hash | Make publication an explicit, authorized action for an eligible API analysis from its originating backend. The backend hashes its cached report and source and submits a transaction with its configured signer. Display the returned report hash, source hash, transaction, and actual demo environment context. | Explain disabled registry routes, expired analyses, and signing or RPC failures. Distinguish a transaction response from a subsequent registry lookup. | Publish a cached analysis through the UI on the intended demo chain. Display the server-returned hashes and transaction. An expired analysis or failed request never shows a publication success. The backend route exists. The frontend flow remains to be built. |
| 6. Verify on the Gno registry | Query the configured registry with the backend report hash. Allow standalone lookup independently of local analysis history. Show found and missing states and identify the registry environment. For a found record, show its hashes, analyzer version, risk, publisher, and block height. | Distinguish malformed hash, valid hash with no record, unavailable registry, and disabled route. | Look up the hash returned by Publish and match the report and source hashes. A valid unknown hash shows “not found”. An RPC error shows “unavailable”. The API and client helper exist. The UI interaction remains to be built. |

## C. Implemented API contracts

The Go router, handlers, and JSON models are authoritative. Paths below are relative to the configured API origin. POST requests use `Content-Type: application/json`. Field names and enum casing are part of the contract.

### Shared behavior

- Handler errors use `{"error":"message","code":400}` with the corresponding HTTP status. Disabled or unmatched routes and intermediary errors may have another response shape.
- CORS uses the backend's `ALLOWED_ORIGINS` allowlist. The API accepts JSON POSTs and GETs, and the CORS middleware handles OPTIONS. A health response from one origin does not confirm browser access from another.
- The router applies a per-IP rate limit, default 10 requests per minute with a burst of 10. Exhaustion returns `429`. The request-body ceiling is the configured maximum source bytes plus 64 KiB of JSON overhead. Oversize requests can be rejected before application processing.
- Analyze, Explain, and Publish share the process-local analysis cache. Registry route registration depends on `ENABLE_REGISTRY`, which defaults to false.

### GET /api/health

No request body or query fields. The handler returns `200` with these string fields:

| Field | Semantics |
|---|---|
| `status` | `ok` when the handler responds. Downstream unavailability does not change this value. |
| `version` | Backend analyzer version. |
| `gnoRpc` | `connected` or `unreachable` from the configured RPC status probe. It does not check publication capability or realm existence. |
| `gemini` | `connected` or `unreachable`. Mock mode reports `connected` without contacting Gemini. |

This route remains available when registry routes are disabled. Settings uses it for connection testing. The model exposes no chain identity, signer readiness, registry flag, or AI mode.

### POST /api/analyze

Request fields `filename` and `sourceCode` are required strings and must be nonblank. The backend accepts a filename string. The upload UI adds a `.gno` extension check. Backend defaults are 102,400 source bytes and 5,000 LF-counted lines. Adjustments use `MAX_SOURCE_BYTES` and `MAX_SOURCE_LINES`. The browser applies fixed default limits and also treats bare CR as a line break.

| `200` field | Type and semantics |
|---|---|
| `id` | String UUID for the cached analysis. Send it as `analysisId` in Explain or Publish. |
| `summary` | String describing the analysis. |
| `riskLevel` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, or `INFO`. Derived from the highest recognized finding severity, with `INFO` for an empty list. |
| `functions` | Array, possibly empty. Each entry includes string `name`, boolean `sensitive`, integer `line`, and string `description`. |
| `findings` | Array, possibly empty. Each entry contains strings `id`, `title`, `file`, `function`, `evidence`, `explanation`, `recommendation`, plus integer `line`. `severity` is `Critical`, `High`, `Medium`, `Low`, or `Informational`. `source` is `static`, `ai`, or `both`. `confidence` is `High`, `Medium`, or `Low`. |
| `metadata` | Object with string `analyzerVersion`, string array `parserErrors`, boolean `aiUsed`, and string `timestamp` serialized from Go time in RFC 3339 form. |
| `disclaimer` | Required security-review disclaimer string. |

`400` covers malformed JSON or missing or blank inputs, `413` covers body or source limits, and `422` covers parse failures. Failed AI enrichment leaves a successful static result with `aiUsed: false`. Real Gemini requires `MOCK_AI=false` and a configured provider credential. Model selection and deadlines are configurable. Registry configuration is independent of analysis.

The frontend validates the response shape and enums, nested arrays, timestamp, and disclaimer before accepting a live API record. It preserves the submitted filename because the response has no top-level filename. It maps the timestamp to the UI report date and keeps the backend metadata. A malformed successful response becomes a client-side contract error.

### POST /api/explain

Request fields `analysisId` and `question` are required nonblank strings. The handler loads cached source and findings and passes them with the question to the configured AI answerer. The response is `200` with string `answer`. Real mode returns provider text, while mock mode returns a synthetic answer.

`400` covers invalid or blank input, `404` means the analysis is absent or expired, and `502` means the AI provider is unavailable or failed. No registry setup is required. The endpoint handles independent questions about one cached report and does not maintain a conversation thread.

### POST /api/registry/publish

Request field `analysisId` is a required nonblank string. The server retrieves the report and source from its cache. The client does not supply hash values to this route.

A `200` response includes string `txHash`, `reportHash`, `sourceHash`, `network`, and `explorerUrl`. Both report and source hashes are hex-encoded SHA-256. `network` and the explorer link come from server configuration.

`400` covers invalid input, `404` covers an absent or expired analysis, `500` covers hash computation failure, and `502` covers registry setup, signing, RPC, or transaction failure. With `ENABLE_REGISTRY=false`, the route is absent. Publishing requires a deployed realm at the configured path, reachable RPC, and a configured, funded backend signing account.

The current Publish route uses that backend signer and does not authenticate callers. CORS and rate limiting do not authorize transactions. Keep the route and credentials restricted to the controlled environment for a local demo. Before enabling Publish on a publicly reachable deployment, agree on server-side authorization and transaction-abuse controls. An unrestricted signer must never be exposed through this route to untrusted clients. The final policy and signer ownership are pending developer agreement.

### GET /api/registry/verify/:reportHash

The path parameter must contain exactly 64 hexadecimal characters after trimming. Use the exact hash returned by Publish for a case-sensitive registry lookup. No request body and no analysis cache entry are needed.

A `200` response has boolean `found`, string `reportHash`, `sourceHash`, `analyzerVersion`, `riskClassification`, and `publisher`, plus integer `publishedAt` representing chain block height. On a miss the handler returns `found: false` with empty strings and zero height. The response does not identify the chain, realm, or transaction.

`400` covers an invalid hash sent to the route, `502` covers registry or RPC failure, and an unregistered or unmatched route can return `404`. This operation requires `ENABLE_REGISTRY=true`, the target realm, and its RPC. It does not require a signer.

### Proposed capability and provenance contract — NOT IMPLEMENTED

The current Health response omits registry enablement, actual chain and realm identity, and AI mode. A Publish `404` may represent an absent route or a missing or expired analysis, and Verify does not identify the chain, realm, or transaction. Analyze supplies no cache deadline or backend identity. Publish returns a transaction hash without an explicit submitted/confirmed state contract. Verify reports whether a hash resolves on the configured registry.

Pending agreement, expose capabilities through an agreed API mechanism or a trusted fixed demo configuration. Any additions to the wire schema or endpoints are **NOT IMPLEMENTED**. The contract should cover registry enabled or disabled, local `gnodev` versus public Testnet or Mainnet, actual chain and realm identity, mock AI versus real Gemini configuration, and analysis cache expiry or unavailability. Separate per-analysis enrichment outcome from the backend's configured AI mode. A cache deadline, if exposed, must allow for earlier eviction or restart.

For the MVP, runtime-validate Publish and Verify responses before displaying status. The UI should distinguish submitted, confirmed on the identified chain, and registry verified. A transaction hash alone supports at most a submitted state. A verified publication requires confirmation and a successful registry lookup on the intended chain and realm with the expected report and source hashes. Malformed responses, inconsistent hashes, and unconfirmed transactions must never display a verified status. For a standalone lookup without a publication transaction, report whether the registry record was found, without asserting confirmation of an unassociated transaction.

## D. Feature implementation status

| Capability | Classification | Evidence and limits |
|---|---|---|
| Backend static analysis, reporting, and validation | Implemented and verified | Offline Go suite passed. Source confirms non-executing parsing, rule evaluation, and the report disclaimer. |
| Analyze browser submission, response adapter, and report presentation | Implemented but verification incomplete | Frontend suite covered mocked transport, normalization, validation, and report fingerprint labeling. A historical live analysis success was reported. The final browser and CORS matrix has not been recorded. |
| Standalone demo and eligible API fallback | Implemented and verified | Frontend automated coverage exercises mode selection, eligible transport failures, and errors that must propagate. Final hosted behavior remains part of the browser matrix. |
| Gemini enrichment and AI answers | Implemented but verification incomplete | Historical real Gemini smoke tests covered backend analysis and follow-up. The latest offline suite does not establish current provider availability. |
| Explain product flow | Partially implemented | Backend handler and frontend client helper exist. No report interaction calls the helper. |
| Canonical hashing and registry realm | Implemented and verified | Offline Go tests and four realm tests passed. |
| Local `gnodev` publish/verify roundtrip | Implemented and historically verified | The recorded roundtrip succeeded on a local chain. |
| Registry Publish and Verify product flow | Partially implemented | Both backend routes exist. The frontend includes a verify helper, with no caller or publish control. It does not associate canonical hashes with analysis records. |
| Health, dashboard trust, and history | Partially implemented | Settings calls the health route, and the browser shows session history. Dashboard metrics and attestation are hardcoded, and the frontend network selection is local UI state. |
| Configurable public RPC support | Implemented but public verification incomplete | The backend accepts configured public Testnet and Mainnet RPC targets. |
| Public realm deployment and publish/verify roundtrip | Pending, no deployment evidence | The project has no recorded public realm deployment or successful public roundtrip. |
| Durable browser report history and production rollout | Not implemented | Reports live in application state, and deployment scaffolding does not establish a running production service. |

**Latest recorded automated evidence:** PR #1 records 28 passing frontend tests, frontend lint, typecheck and build, offline Go tests, Gno lint, and four passing realm tests. **Historical live evidence:** real Gemini backend smoke tests, a reported browser analysis success, and a local `gnodev` roundtrip. This document was prepared by source inspection. No checks or services were run for this documentation change.

## E. Data integrity and user trust

- **API versus browser demo.** With a configured endpoint, API results are labeled live API. Without one, the browser runs its standalone demo engine. If fallback is enabled, connection failures, client timeouts, and HTTP `502`, `503`, or `504` can produce a labeled demo result with an explanation. Input rejection, malformed successful responses, and local processing failures surface as errors. `VITE_API_STRICT` sets the initial fallback default. Saved settings can override the default.
- **Analysis origin.** The current adapter retains the backend analysis ID without retaining the endpoint that issued it. For the MVP, API-generated records must retain their originating backend identity. If settings change, Explain and Publish must use the original backend or require reanalysis. Disable these actions for standalone demo, fallback demo, and seeded sample records. Expired or unavailable IDs must prompt reanalysis. Standalone registry lookup can accept a canonical report hash independently of local report history.
- **Real Gemini versus mock AI.** `aiUsed` identifies successful backend enrichment, which may be mock enrichment. Likewise, health can say `connected` in mock mode. Neither response field proves real-provider use. The MVP must disclose the actual backend mode through agreed configuration or an explicit API field. The real enrichment validator decodes strict JSON and checks finding locations and evidence against parsed or submitted source. Follow-up answers are AI-generated text and still require review.
- **Fingerprint and canonical hashes.** The browser can generate a local fingerprint in either report mode. It uses Web Crypto SHA-256 when available and labels its 32-bit FNV-1a fallback as a non-cryptographic checksum. The backend canonical report hash is SHA-256 of serialized report JSON after ordering functions, findings, and parser errors. The source hash is SHA-256 of the original submitted source bytes. Report IDs and timestamps are part of the report. Reanalysis can produce a different report hash for identical source.
- **Verification claims.** A successful registry lookup establishes that the configured realm returned a record for that hash. It does not validate the review, certify a deployment, or identify the human who clicked Publish. The realm records its immediate caller, which is the configured backend signer for backend submissions, and stores block height. It currently overwrites entries for duplicate report hashes, so the product must avoid claims of immutable first publication.
- **Network provenance.** `GNO_NETWORK` selects configured RPC settings. `network: "testnet"` and the accompanying explorer URL may be returned for local `gnodev` if configured under that label. They alone cannot establish a public transaction. An actual public claim requires a lookup against the identified public chain and realm. Local mode must say local and avoid presenting a public explorer link as evidence.
- **Sample data and retention.** The dashboard has sample metrics and a hardcoded trust panel. History starts with seeded sample records. New reports remain in browser application state until reload or reset. Settings persistence does not persist reports. The server cache holds source and analysis artifacts in memory, defaults to 100 entries and 30 minutes, and can lose entries through expiration, eviction, or process restart. A report can remain visible after its server ID stops working. Registry lookup remains independent of the cache.
- **Confidentiality and disclaimer.** The live path sends submitted source to the backend and real AI mode can send source and analysis context to Gemini. Registry publication writes hashes and report metadata to the configured chain. Keep the backend disclaimer visible on reports, including demo results, and never treat the absence of findings as a safety guarantee.

## F. Remaining MVP scope

| Priority | Proposed scope |
|---|---|
| P0 | Complete the browser journey on one declared environment. Validate Analyze and CORS with the final setup, connect Explain, and wire Publish and Verify through the canonical backend report hash. Use the existing local `gnodev` flow for the minimum demonstration. Clearly label API, demo, AI mode, samples, and local chain state. Remove or label any hardcoded trust claim before the demo. Exercise expired-cache, invalid-input, and unavailable-service states. Keep Publish and its signer restricted to the demo environment. Publicly reachable publishing requires agreed authorization and transaction-abuse controls before enablement. |
| P1 | Connect dashboard indicators and network context to real backend or registry state, harden retry and operator workflows, agree on duplicate publication and signing controls, and validate a public Testnet roundtrip and deployment configuration. If the team commits to a public transaction in the hackathon demo, promote public Testnet verification to P0. |
| P2 | Plan production or Mainnet rollout, durable history, stronger access and signing controls, and broader rule and end-to-end coverage. |

A credible local MVP demonstrates one valid source submission through Explain and an actual local publish/verify roundtrip, plus a meaningful failure path. An explicitly labeled local chain meets this proposed scope. Public deployment is a separate decision.

## G. Proposed collaboration responsibilities

| Owner | Proposed responsibility |
|---|---|
| Backend and registry developer | Backend routes and models, Gemini, report canonicalization and hashing, Gno realm and chain configuration, cache and server security controls, backend and realm tests. |
| Frontend developer | Submission UX, report rendering, Explain, Publish and Verify controls, dashboard trust labels and states, frontend tests, and browser usability. |
| Shared | API schemas, fixtures and error semantics, integration ownership, MVP acceptance, release verification, documentation, and deployment readiness. |

Both developers must agree to this split. Proposed working practice is to review contract changes jointly, pair incompatible wire changes with client updates, and agree on branch ownership and allowed agent changes before parallel implementation. Each developer reviews changes to the other side of a shared contract. Deployment and on-chain actions require separately agreed authorization.

### Pending developer decisions

| Decision | Both developers need to agree on |
|---|---|
| Demo network | Controlled local `gnodev` or public Testnet, and which evidence the demo will show. |
| Publish authorization and signer ownership | Who can publish, who operates the signer, and how the deployment enforces access. |
| Transaction fees | Who funds the signer and what limits or quotas apply. |
| Capability and provenance contract | How to expose or configure registry availability, chain and realm, AI mode, cache expiry, and confirmation evidence. |
| API analysis origin | Whether old reports reuse the original backend or require reanalysis after an endpoint change. |
| Duplicate reports | Whether repeated publication overwrites, rejects, or follows a separately defined update policy. |
| Retry and uncertain outcomes | How to reconcile a timeout or unresolved transaction before retrying. |
| Acceptance testing | Who prepares fixtures, runs browser and backend checks, records evidence, and signs off. |
| Frontend and backend ownership | Confirm or revise the proposed split above, including shared integration responsibilities. |

Report retention beyond the session also remains open.

## H. MVP acceptance checklist

Record the tested commit, frontend origin, backend configuration and AI mode, chain and realm, test dates, and observed outcomes. Verify these checks in the agreed demo environment before calling it complete.

- [ ] From the allowed browser origin, analyze a known Gno fixture using the running backend with browser fallback disabled. Capture the real API ID and displayed analyzer version. Verify CORS preflight and reproduce the second source input path through upload or paste. For a demo claiming real Gemini, run with mock disabled and verify provider use alongside report provenance.
- [ ] Compare the rendered report with the backend response for risk, findings count, severity, source location, evidence, and disclaimer. Verify an empty findings list displays correctly and retains the disclaimer.
- [ ] Ask a follow-up question from the report, see the answer, then exercise an expired ID and simulated AI unavailability. Verify recovery guidance and retention of the question.
- [ ] Attempt Explain and Publish from a standalone demo record, a fallback record, and a seeded sample. Each action is unavailable and sends no API request. Change the API endpoint with a valid report open. The action must use the original backend or prompt reanalysis. An expired ID provides recovery instructions. Verify a canonical hash from a fresh browser session with no analysis history.
- [ ] For a controlled local demo, verify Publish and signer credentials remain restricted to that environment. Before enabling a publicly reachable route, agree on authorization and transaction-abuse controls and verify a denied caller cannot submit a transaction. Opening or verifying a report must never publish it. Publish requires an explicit authorized action.
- [ ] Publish the same API analysis, capture the transaction and canonical hashes, confirm the transaction on the declared chain, then verify the report and source hashes in the intended realm. Inspect publisher and block height. Distinguish a disabled registry from an expired analysis, and a valid unknown hash from malformed input or registry unavailability.
- [ ] Exercise submitted, confirmed, and registry-verified states. Inject malformed Publish and Verify responses, mismatched hashes, and an unconfirmed transaction. The UI must validate responses at runtime and withhold verified status for each case. A standalone lookup may show a record exists but cannot confirm an unassociated transaction.
- [ ] Exercise blank or malformed input, oversized source, rate limit, malformed API JSON or response shape, and an eligible unavailable-service case. Confirm errors never create a fake success, and an enabled eligible fallback is visibly labeled demo.
- [ ] Inspect seeded entries, hardcoded metrics, demo fallback, mock AI, local fingerprints, and on-chain claims. Each must accurately describe the source of its data. Local runs must show local chain context. A public demonstration additionally requires lookup evidence for the actual public chain and realm.
- [ ] Run the agreed frontend, backend, and realm regression checks and record the results and limitations. Both developers sign off on the API contract and handoff before release.

## Source references

- [Routes and middleware wiring](../backend/cmd/api/main.go), [wire models](../backend/internal/models/models.go), [handlers](../backend/internal/handlers), [runtime configuration](../backend/internal/config/config.go), and [cache](../backend/internal/cache/cache.go).
- [Submission form](../frontend/src/hooks/useAnalysisForm.ts), [API client](../frontend/src/lib/api-client.ts), [analysis adapter](../frontend/src/lib/analysis-engine.ts), [report modal](../frontend/src/components/analysis/ReportModal.tsx), [browser state](../frontend/src/app/AppProvider.tsx), and [sample data](../frontend/src/data/mock-data.ts).
- [Gemini client](../backend/internal/services/ai/gemini.go), [AI validation](../backend/internal/services/ai/validate.go), [registry hashing and client](../backend/internal/services/registry/publisher.go), and [registry realm](../backend/gno/report_registry/report_registry.gno).
- [Current state and verification evidence](CURRENT_STATE.md), [decisions](DECISIONS.md), and [handover](HANDOVER.md).
