export const DISCLAIMER_TEXT =
  'RealmGuard provides AI-assisted code understanding and security review. This is not a formal audit and does not guarantee that the contract is safe or free of vulnerabilities. All findings require developer verification.';

export const ANALYZER_VERSION = '2.4.1';

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024;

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
