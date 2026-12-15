import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import type { AnalysisRecord, Severity } from '@/types';

const metrics = [
  { severity: 'Critical', label: 'Critical vulnerabilities', status: 'Action required', icon: 'gpp_bad', color: 'text-error', badge: 'critical' },
  { severity: 'High', label: 'High-risk findings', status: 'Review soon', icon: 'warning', color: 'text-warning', badge: 'high' },
  { severity: 'Medium', label: 'Medium-risk findings', status: 'Moderate', icon: 'shield', color: 'text-tertiary', badge: 'medium' },
  { severity: 'Low', label: 'Low-risk findings', status: 'Low severity', icon: 'verified_user', color: 'text-success', badge: 'low' },
] as const;

export function MetricsGrid({ analyses }: { analyses: readonly AnalysisRecord[] }) {
  const counts: Record<Severity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0, Informational: 0 };
  const liveAnalyses = analyses.filter((analysis) => analysis.mode === 'api' && !analysis.sample);
  for (const analysis of liveAnalyses) {
    for (const finding of analysis.findings) counts[finding.severity] += 1;
  }

  return (
    <section
      aria-label="Live API findings"
      className="grid grid-cols-1 items-stretch gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="col-span-full text-body-sm text-outline">
        <p>Live API findings · Current session</p>
        {liveAnalyses.length === 0 && <p>No completed Live API analyses in this session.</p>}
        {counts.Informational > 0 && (
          <p>Informational findings (excluded from the cards): {counts.Informational}</p>
        )}
      </div>
      {metrics.map((metric) => (
        <article
          key={metric.severity}
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="flex h-full flex-col justify-between gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low p-gutter-lg"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface-variant">
              {metric.label}
            </h2>
            <Icon
              name={metric.icon}
              className={cn('text-title-lg', metric.color)}
            />
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {counts[metric.severity]}
            </p>
            <Badge tone={metric.badge}>{counts[metric.severity] ? metric.status : 'None'}</Badge>
          </div>
        </article>
      ))}
    </section>
  );
}
