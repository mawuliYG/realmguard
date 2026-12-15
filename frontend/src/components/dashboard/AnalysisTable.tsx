import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { formatAnalysisDate, riskPresentation } from '@/lib/format';
import type { AnalysisRecord } from '@/types';

interface AnalysisTableProps {
  analyses: AnalysisRecord[];
  onViewReport: (analysis: AnalysisRecord) => void;
  className?: string;
}

export function AnalysisTable({
  analyses,
  onViewReport,
  className,
}: AnalysisTableProps) {
  return (
    <div
      data-component-id="table-standard"
      data-component-type="table"
      data-component-variant="standard"
      className={cn(
        'w-full overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-low',
        className,
      )}
    >
      <table className="w-full border-collapse text-left">
        <thead className="border-b border-outline-variant bg-surface-container">
          <tr>
            <th scope="col" className="px-gutter-lg py-gutter-md">
              <span className="font-label text-label-md text-on-surface-variant">
                Contract name
              </span>
            </th>
            <th scope="col" className="px-gutter-lg py-gutter-md">
              <span className="font-label text-label-md text-on-surface-variant">
                Analysis date
              </span>
            </th>
            <th scope="col" className="px-gutter-lg py-gutter-md">
              <span className="font-label text-label-md text-on-surface-variant">
                Risk level
              </span>
            </th>
            <th scope="col" className="px-gutter-lg py-gutter-md text-right">
              <span className="font-label text-label-md text-on-surface-variant">
                Report
              </span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant">
          {analyses.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-gutter-lg py-section">
                <div className="flex flex-col items-center gap-gutter-xs text-center">
                  <Icon
                    name="history"
                    className="text-headline-md text-outline"
                  />
                  <p className="font-body text-body-md text-on-surface-variant">
                    No analyses match the current filters.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            analyses.map((analysis) => {
              const risk = riskPresentation(analysis.riskLevel);

              return (
                <tr
                  key={analysis.id}
                  className="transition-colors duration-state-change hover:bg-surface-container"
                >
                  <td className="px-gutter-lg py-gutter-md">
                    <div className="flex flex-col">
                      <span className="font-mono text-mono-md text-on-surface">
                        {analysis.filename}{analysis.sample ? ' (sample)' : ''}
                      </span>
                      <span className="font-mono text-mono-sm text-outline">
                        {analysis.realmPath}
                      </span>
                    </div>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <span className="font-body text-body-md whitespace-nowrap text-on-surface-variant tabular-nums">
                      {formatAnalysisDate(analysis.createdAt)}
                    </span>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <Badge tone={risk.tone}>{risk.label}</Badge>
                  </td>
                  <td className="px-gutter-lg py-gutter-md text-right">
                    <button
                      type="button"
                      onClick={() => onViewReport(analysis)}
                      aria-label={`View report for ${analysis.filename}`}
                      className="rounded-sm font-label text-label-md text-primary transition-colors duration-state-change hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    >
                      View report
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
