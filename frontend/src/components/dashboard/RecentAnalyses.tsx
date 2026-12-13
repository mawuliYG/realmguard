import { Link } from 'react-router-dom';
import { AnalysisTable } from '@/components/dashboard/AnalysisTable';
import type { AnalysisRecord } from '@/types';

interface RecentAnalysesProps {
  analyses: AnalysisRecord[];
  onViewReport: (analysis: AnalysisRecord) => void;
}

export function RecentAnalyses({ analyses, onViewReport }: RecentAnalysesProps) {
  return (
    <section
      aria-labelledby="recent-analyses-heading"
      className="flex flex-col gap-gutter-md"
    >
      <div className="flex items-center justify-between gap-gutter-md">
        <h2
          id="recent-analyses-heading"
          className="font-title text-title-lg text-on-surface"
        >
          Recent Analyses
        </h2>
        <Link
          to="/analysis-history"
          className="rounded-sm font-label text-label-md text-primary transition-colors duration-state-change hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        >
          View all history
        </Link>
      </div>
      <AnalysisTable analyses={analyses} onViewReport={onViewReport} />
    </section>
  );
}
