import { DASHBOARD_METRICS, type DashboardMetric } from '@/data/mock-data';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';

const toneClasses: Record<DashboardMetric['tone'], string> = {
  error: 'text-error',
  warning: 'text-warning',
  tertiary: 'text-tertiary',
  success: 'text-success',
};

export function MetricsGrid() {
  return (
    <section
      aria-label="Sample metrics"
      className="grid grid-cols-1 items-stretch gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4"
    >
      <p className="col-span-full text-body-sm text-outline">Sample metrics · illustrative data</p>
      {DASHBOARD_METRICS.map((metric) => (
        <article
          key={metric.id}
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
              className={cn('text-title-lg', toneClasses[metric.tone])}
            />
          </header>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {metric.value}
            </p>
            <Badge tone={metric.badge}>{metric.status}</Badge>
          </div>
        </article>
      ))}
    </section>
  );
}
