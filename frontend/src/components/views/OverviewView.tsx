import { useApp } from '@/app/AppProvider';
import {
  DEFAULT_FILENAME,
  DEFAULT_REALM_PATH,
  MOCK_CONTRACT_SOURCE,
} from '@/data/mock-data';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { AnalysisWorkspace } from '@/components/dashboard/AnalysisWorkspace';
import { MetricsGrid } from '@/components/dashboard/MetricsGrid';
import { RecentAnalyses } from '@/components/dashboard/RecentAnalyses';
import { TrustPanel } from '@/components/dashboard/TrustPanel';
import { PageHeader } from '@/components/layout/PageHeader';
import type { AnalysisOutcome } from '@/types';

export function OverviewView() {
  useDocumentTitle('Security Overview');
  const { analyses, addAnalysis, openReport } = useApp();

  const handleComplete = (outcome: AnalysisOutcome) => {
    addAnalysis(outcome.analysis);
    openReport(outcome.analysis);
  };

  return (
    <>
      <PageHeader
        title="Security Overview"
        description="Review Gno smart contracts, inspect findings, and look up canonical report hashes."
      />

      <MetricsGrid analyses={analyses} />

      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        <div className="flex flex-col gap-gutter-xl lg:col-span-8">
          <AnalysisWorkspace
            initialSource={MOCK_CONTRACT_SOURCE}
            initialFilename={DEFAULT_FILENAME}
            initialRealmPath={DEFAULT_REALM_PATH}
            onComplete={handleComplete}
          />
          <RecentAnalyses
            analyses={analyses.slice(0, 4)}
            onViewReport={openReport}
          />
        </div>

        <aside className="flex flex-col gap-gutter-lg lg:col-span-4">
          <TrustPanel />
        </aside>
      </div>
    </>
  );
}
