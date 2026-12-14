import type { RiskLevel, Severity } from '@/types';

const RISK_LABELS: Record<RiskLevel, Severity> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  INFO: 'Informational',
};

export type BadgeTone =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'info'
  | 'success'
  | 'primary'
  | 'neutral';

export interface RiskPresentation {
  label: Severity;
  tone: BadgeTone;
  description: string;
}

const RISK_PRESENTATION: Record<RiskLevel, RiskPresentation> = {
  CRITICAL: {
    label: 'Critical',
    tone: 'critical',
    description: 'Immediate remediation required before deployment.',
  },
  HIGH: {
    label: 'High',
    tone: 'high',
    description: 'Review and remediate before production use.',
  },
  MEDIUM: {
    label: 'Medium',
    tone: 'medium',
    description: 'Review soon; exploitability depends on context.',
  },
  LOW: {
    label: 'Low',
    tone: 'low',
    description: 'Informational or low-impact observation.',
  },
  INFO: {
    label: 'Informational',
    tone: 'success',
    description: 'No actionable findings were detected.',
  },
};

export function riskPresentation(risk: RiskLevel): RiskPresentation {
  return RISK_PRESENTATION[risk] ?? RISK_PRESENTATION.INFO;
}

export function severityToRisk(severity: Severity): RiskLevel {
  switch (severity) {
    case 'Critical':
      return 'CRITICAL';
    case 'High':
      return 'HIGH';
    case 'Medium':
      return 'MEDIUM';
    case 'Low':
      return 'LOW';
    default:
      return 'INFO';
  }
}

export function riskLabel(risk: RiskLevel): Severity {
  return RISK_LABELS[risk] ?? 'Informational';
}

export function formatAnalysisDate(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatTimestamp(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(date);
}

/** Middle-truncates a hash while retaining a representative prefix and suffix. */
export function truncateMiddle(value: string, start = 16, end = 8): string {
  if (value.length <= start + end + 3) {
    return value;
  }

  return `${value.slice(0, start)}...${value.slice(-end)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sourceByteLength(source: string): number {
  return new TextEncoder().encode(source).byteLength;
}

export function countSourceLines(source: string): number {
  if (!source) {
    return 0;
  }

  return source.split(/\r\n|\r|\n/).length;
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return count === 1 ? singular : plural;
}

export function isRiskLevel(value: unknown): value is RiskLevel {
  return (
    value === 'CRITICAL' ||
    value === 'HIGH' ||
    value === 'MEDIUM' ||
    value === 'LOW' ||
    value === 'INFO'
  );
}

export function maskTxHash(hash: string): string {
  return truncateMiddle(hash, 6, 4);
}
