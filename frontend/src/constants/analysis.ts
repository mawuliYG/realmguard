export const DISCLAIMER_TEXT =
  'RealmGuard provides AI-assisted code understanding and security review. This is not a formal audit and does not guarantee that the contract is safe or free of vulnerabilities. All findings require developer verification.';

/**
 * Frontend analyzer label used only for local demo reports.
 * Live API responses must display the backend-provided analyzerVersion.
 */
export const DEMO_ANALYZER_VERSION = '2.4.1-demo';

/**
 * Frontend defaults aligned with backend config defaults (backend/internal/config/config.go).
 * If the backend is configured with different limits, the backend remains authoritative and
 * will return a 413; keep these in sync with backend defaults/configured deployment.
 */
export const MAX_SOURCE_BYTES = 102_400; // 100 KB (backend default MAX_SOURCE_BYTES)
export const MAX_SOURCE_LINES = 5_000;  // backend default MAX_SOURCE_LINES

export const MAX_SOURCE_BYTES_LABEL = '100 KB';
export const MAX_SOURCE_LIMIT_SUMMARY = `${MAX_SOURCE_BYTES_LABEL} / ${MAX_SOURCE_LINES.toLocaleString('en-US')} lines`;

export const API_TIMEOUT_MS = 60_000;

export const DEMO_ANALYSIS_DELAY_MS = 900;

export const READY_STATUS =
  'Ready to scan for reentrancy, overflow, and realm permission flaws.';

export const ANALYZING_STATUS =
  'Analyzing AST and Gno.land state transitions...';

export const COPY_FINGERPRINT_HINT =
  'Deterministic hash of AST + findings payload.';

export const NAVIGATION = [
  { label: 'Overview', to: '/overview', icon: 'dashboard' },
  { label: 'New Analysis', to: '/new-analysis', icon: 'troubleshoot' },
  { label: 'Analysis History', to: '/analysis-history', icon: 'history' },
  { label: 'Documentation', to: '/documentation', icon: 'menu_book' },
  { label: 'Settings', to: '/settings', icon: 'settings' },
] as const;
