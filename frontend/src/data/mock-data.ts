import {
  DEMO_ANALYZER_VERSION,
  COPY_FINGERPRINT_HINT,
  DISCLAIMER_TEXT,
} from '@/constants/analysis';
import type {
  AnalysisRecord,
  AnalyzerRule,
  AppSettings,
  SampleContract,
} from '@/types';
import type { IconName } from '@/types/icons';

export const MOCK_CONTRACT_SOURCE = `package vault

import (
    "std"
    "gno.land/p/demo/grc/grc20"
)

func Withdraw(amount uint64) {
    caller := std.PrevRealm().Addr()
    if balances[caller] < amount {
        panic("insufficient balance")
    }
    // State update occurs after external call
    token.Transfer(caller, amount)
    balances[caller] -= amount
}`;

export const DEFAULT_REALM_PATH = 'gno.land/r/gnoswap/vault';

export const DEFAULT_FILENAME = 'grc20_vault.gno';

/** The visible truncated fingerprint intentionally matches the Stitch export. */
export const PRIMARY_FINGERPRINT =
  '9f84c2e1b80d44a7e12c09d211fa08c3a74c0e6b1d5a2f90c8e4b7a17b03a41d';

export interface DashboardMetric {
  id: string;
  label: string;
  value: number;
  status: string;
  icon: IconName;
  tone: 'error' | 'warning' | 'tertiary' | 'success';
  badge: 'critical' | 'high' | 'medium' | 'low';
}

export const DASHBOARD_METRICS: DashboardMetric[] = [
  {
    id: 'critical',
    label: 'Critical vulnerabilities',
    value: 3,
    status: 'Action required',
    icon: 'gpp_bad',
    tone: 'error',
    badge: 'critical',
  },
  {
    id: 'high',
    label: 'High-risk findings',
    value: 7,
    status: 'Review soon',
    icon: 'warning',
    tone: 'warning',
    badge: 'high',
  },
  {
    id: 'medium',
    label: 'Medium-risk findings',
    value: 14,
    status: 'Moderate',
    icon: 'shield',
    tone: 'tertiary',
    badge: 'medium',
  },
  {
    id: 'low',
    label: 'Low-risk findings',
    value: 22,
    status: 'Informational',
    icon: 'verified_user',
    tone: 'success',
    badge: 'low',
  },
];

interface MockRecordSeed {
  id: string;
  filename: string;
  realmPath: string;
  createdAt: string;
  riskLevel: AnalysisRecord['riskLevel'];
  summary: string;
  findings: AnalysisRecord['findings'];
  functions: AnalysisRecord['functions'];
  fingerprint: string;
  aiUsed?: boolean;
}

function mockRecord(seed: MockRecordSeed): AnalysisRecord {
  return {
    ...seed,
    metadata: {
      analyzerVersion: DEMO_ANALYZER_VERSION,
      parserErrors: [],
      aiUsed: seed.aiUsed ?? true,
      timestamp: seed.createdAt,
    },
    disclaimer: DISCLAIMER_TEXT,
    mode: 'demo',
  };
}

export const MOCK_ANALYSES: AnalysisRecord[] = [
  mockRecord({
    id: 'mock-vault',
    filename: 'grc20_vault.gno',
    realmPath: 'gno.land/r/gnoswap/vault',
    createdAt: '2026-12-13T10:24:00Z',
    riskLevel: 'CRITICAL',
    summary:
      'Withdraw debits the caller balance after an external token transfer, exposing a reentrancy path. Caller identity is checked, but withdrawal amounts are not capped.',
    fingerprint: PRIMARY_FINGERPRINT,
    findings: [
      {
        id: 'RG-002-f1',
        title: 'State update after external call',
        severity: 'Critical',
        source: 'both',
        file: 'grc20_vault.gno',
        line: 15,
        function: 'Withdraw',
        evidence: 'balances[caller] -= amount',
        explanation:
          'Withdraw transfers tokens before debiting the caller balance. If the transfer re-enters Withdraw, the balance check can be evaluated against stale state, enabling repeated withdrawals.',
        recommendation:
          'Debit balances[caller] before token.Transfer and add a reentrancy guard around external calls.',
        confidence: 'High',
      },
      {
        id: 'RG-001-f1',
        title: 'Withdraw amount is not capped',
        severity: 'High',
        source: 'ai',
        file: 'grc20_vault.gno',
        line: 8,
        function: 'Withdraw',
        evidence: 'func Withdraw(amount uint64) {',
        explanation:
          'The exported Withdraw function accepts an arbitrary uint64. A compromised caller can drain the vault in a single transaction once the reentrancy path is triggered.',
        recommendation:
          'Enforce a per-realm withdrawal limit and emit an event for every withdrawal.',
        confidence: 'Medium',
      },
      {
        id: 'RG-006-f1',
        title: 'Transfer recipient is not validated',
        severity: 'Medium',
        source: 'static',
        file: 'grc20_vault.gno',
        line: 14,
        function: 'Withdraw',
        evidence: 'token.Transfer(caller, amount)',
        explanation:
          'The transfer uses the derived caller address without checking whether the recipient can hold GRC20 balances.',
        recommendation:
          'Validate the recipient address before transferring tokens and handle token transfer failures explicitly.',
        confidence: 'Low',
      },
    ],
    functions: [
      {
        name: 'Withdraw',
        sensitive: true,
        line: 8,
        description: 'Exported function mutating balances after an external call',
      },
    ],
  }),
  mockRecord({
    id: 'mock-treasury',
    filename: 'dao_treasury.gno',
    realmPath: 'gno.land/r/gov/treasury',
    createdAt: '2026-12-12T16:40:00Z',
    riskLevel: 'HIGH',
    summary:
      'Guardian assignment is callable by any realm and the distribution loop iterates over an unbounded holder set. Both paths can be abused to block treasury operations.',
    fingerprint:
      '37c2d8a411e6b9f04c7a55d03e91b8c6fa2d1e70c4b93f8a6d0e27b5c19a4f86',
    findings: [
      {
        id: 'RG-001-f2',
        title: 'Missing caller check',
        severity: 'High',
        source: 'both',
        file: 'dao_treasury.gno',
        line: 22,
        function: 'SetGuardian',
        evidence: 'func SetGuardian(addr std.Address) {',
        explanation:
          'SetGuardian mutates the guardian address without calling std.PrevRealm or std.PreviousRealm to verify the caller identity.',
        recommendation:
          'Verify caller authorization via std.PrevRealm().Addr() before mutating treasury state.',
        confidence: 'High',
      },
      {
        id: 'RG-004-f1',
        title: 'Unbounded loop',
        severity: 'Medium',
        source: 'static',
        file: 'dao_treasury.gno',
        line: 48,
        function: 'Distribute',
        evidence: 'for _, holder := range holders {',
        explanation:
          'Distribute iterates over every holder in one transaction. As the holder set grows, the transaction can exceed the block gas limit and become permanently unusable.',
        recommendation:
          'Process distributions in bounded batches with a cursor or use a pull-based claim model.',
        confidence: 'Medium',
      },
    ],
    functions: [
      {
        name: 'SetGuardian',
        sensitive: true,
        line: 22,
        description: 'Exported function mutating the treasury guardian',
      },
      {
        name: 'Distribute',
        sensitive: true,
        line: 48,
        description: 'Loops over all holders within a single transaction',
      },
    ],
  }),
  mockRecord({
    id: 'mock-marketplace',
    filename: 'nft_marketplace.gno',
    realmPath: 'gno.land/r/market/core',
    createdAt: '2026-12-10T09:12:00Z',
    riskLevel: 'MEDIUM',
    summary:
      'Listing ownership is tracked by token ID only, so a relisted token can inherit stale price data. A render helper also interpolates unescaped user input.',
    fingerprint:
      'b6e0a1d49c7f3825e4a0b9d21c86f7350ae4d7c91b28f6a35d0c9e74b1a82f60',
    findings: [
      {
        id: 'RG-005-f1',
        title: 'Render input injection',
        severity: 'Medium',
        source: 'ai',
        file: 'nft_marketplace.gno',
        line: 71,
        function: 'Render',
        evidence: 'return "# " + listing.Name',
        explanation:
          'Render concatenates a user-controlled listing name into Markdown without escaping metacharacters, allowing injected links or formatting.',
        recommendation:
          'Escape Markdown metacharacters and validate listing names when they are created.',
        confidence: 'Medium',
      },
    ],
    functions: [
      {
        name: 'List',
        sensitive: true,
        line: 31,
        description: 'Creates a listing and records the requested price',
      },
      {
        name: 'Render',
        sensitive: false,
        line: 71,
        description: 'Renders user-controlled listing metadata as Markdown',
      },
    ],
  }),
  mockRecord({
    id: 'mock-boards',
    filename: 'boards_auth.gno',
    realmPath: 'gno.land/r/demo/boards',
    createdAt: '2026-12-08T13:05:00Z',
    riskLevel: 'LOW',
    summary:
      'The board helpers delegate authorization to the parent realm correctly. One helper returns a mutable slice without documentation, which should be clarified.',
    fingerprint:
      '1e9c7b52d804a3f6c21e58b0d47a9c3f6e812b45d0c37a9f4b5e26c8d1307a94',
    findings: [
      {
        id: 'RG-002-f2',
        title: 'Mutable slice exposure',
        severity: 'Low',
        source: 'static',
        file: 'boards_auth.gno',
        line: 35,
        function: 'GetThreads',
        evidence: 'return threads',
        explanation:
          'GetThreads returns the realm-owned threads slice to callers. Downstream code could mutate elements without going through the board API.',
        recommendation:
          'Return a defensive copy or document the read-only contract of the returned slice.',
        confidence: 'Low',
      },
    ],
    functions: [
      {
        name: 'GetThreads',
        sensitive: false,
        line: 35,
        description: 'Returns realm-owned threads to callers',
      },
      {
        name: 'CreateThread',
        sensitive: true,
        line: 52,
        description: 'Verifies board membership before creating a thread',
      },
    ],
  }),
];

export const TRUST_VERIFICATION = {
  status: 'Synced',
  blockHeight: '4,812,904',
  latency: '42 ms',
  attestation: 'Attested',
  realmPath: 'gno.land/r/realmguard/registry',
  txHash: '0x8f3a...c91e',
  fingerprint: PRIMARY_FINGERPRINT,
  fingerprintHint: COPY_FINGERPRINT_HINT,
} as const;

export const NETWORK_LABELS = {
  testnet: 'Gno.land Testnet 4',
  mainnet: 'Gno.land Mainnet',
} as const;

export const ENGINE_INFO = {
  version: DEMO_ANALYZER_VERSION,
  description: 'Static + AI taint analyzer',
} as const;

export const SAMPLE_CONTRACTS: SampleContract[] = [
  {
    id: 'vault',
    filename: 'grc20_vault.gno',
    realmPath: 'gno.land/r/gnoswap/vault',
    title: 'GRC20 vault',
    description:
      'Withdrawal flow with an external token transfer and deferred balance update.',
    riskLevel: 'CRITICAL',
    code: MOCK_CONTRACT_SOURCE,
  },
  {
    id: 'counter',
    filename: 'safe_counter.gno',
    realmPath: 'gno.land/r/demo/counter',
    title: 'Safe counter',
    description:
      'Caller-scoped state mutation with explicit realm authorization.',
    riskLevel: 'LOW',
    code: `package counter

import (
    "std"
)

var counts map[std.Address]int64

func Increment() {
    caller := std.PrevRealm().Addr()
    counts[caller] += 1
}

func GetCount(addr std.Address) int64 {
    return counts[addr]
}`,
  },
  {
    id: 'marketplace',
    filename: 'nft_marketplace.gno',
    realmPath: 'gno.land/r/market/core',
    title: 'NFT marketplace',
    description:
      'Listing renderer that interpolates user-controlled metadata into Markdown.',
    riskLevel: 'MEDIUM',
    code: `package marketplace

import (
    "std"
    "gno.land/p/demo/ufmt"
)

var listings map[string]Listing

type Listing struct {
    Owner std.Address
    Name  string
    Price int64
}

func List(name string, price int64) {
    caller := std.PrevRealm().Addr()
    listings[name] = Listing{Owner: caller, Name: name, Price: price}
}

func Render() string {
    out := ""
    for _, listing := range listings {
        out += "# " + listing.Name + "\\n"
        out += ufmt.Sprintf("Price: %d\\n", listing.Price)
    }
    return out
}`,
  },
];

export const ANALYZER_RULES: AnalyzerRule[] = [
  {
    id: 'RG-001',
    title: 'Missing Caller Check',
    severity: 'High',
    summary:
      'An exported function mutates realm state without verifying the caller via std.PrevRealm().',
  },
  {
    id: 'RG-002',
    title: 'Mutable State Exposure',
    severity: 'High',
    summary:
      'Realm-owned state or a mutable reference is returned directly to callers.',
  },
  {
    id: 'RG-003',
    title: 'Unsafe Import',
    severity: 'Medium',
    summary:
      'The package imports a path outside the allowlisted std and gno.land namespaces.',
  },
  {
    id: 'RG-004',
    title: 'Unbounded Loop',
    severity: 'Medium',
    summary:
      'A loop iterates over an unbounded collection inside a single transaction.',
  },
  {
    id: 'RG-005',
    title: 'Render Input Injection',
    severity: 'High',
    summary:
      'Render output includes user-controlled strings without escaping or validation.',
  },
  {
    id: 'RG-006',
    title: 'IsUserCall Misuse',
    severity: 'Medium',
    summary:
      'Authorization relies on IsUserCall without accounting for realm-to-realm calls.',
  },
];

export const DOCUMENTED_ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/analyze',
    description: 'Parse a .gno contract, run static rules, and enrich with Gemini.',
  },
  {
    method: 'POST',
    path: '/api/explain',
    description: 'Ask a grounded follow-up question about a cached analysis.',
  },
  {
    method: 'POST',
    path: '/api/registry/publish',
    description: 'Anchor the canonical report hash to the Gno report registry.',
  },
  {
    method: 'GET',
    path: '/api/registry/verify/:reportHash',
    description: 'Verify a published report against its on-chain attestation.',
  },
  {
    method: 'GET',
    path: '/api/health',
    description: 'Report analyzer, Gemini, and Gno RPC availability.',
  },
] as const;

const envApiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim();

export const DEFAULT_APP_SETTINGS: AppSettings = {
  apiBaseUrl: envApiBaseUrl,
  network: 'testnet',
  fallbackToDemo: import.meta.env.VITE_API_STRICT !== 'true',
};
