import { useState } from 'react';
import { useApp } from '@/app/AppProvider';
import { SAMPLE_CONTRACTS } from '@/data/mock-data';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/cn';
import { riskPresentation } from '@/lib/format';
import { AnalysisWorkspace } from '@/components/dashboard/AnalysisWorkspace';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import type { AnalysisOutcome } from '@/types';

const PIPELINE = [
  {
    icon: 'code' as const,
    title: 'Parse without execution',
    description:
      'Gno AST tooling extracts functions, imports, and state access. Submitted code never runs.',
  },
  {
    icon: 'troubleshoot' as const,
    title: 'Apply static rules',
    description:
      'Six deterministic checks flag caller gaps, unbounded loops, unsafe imports, and render injection.',
  },
  {
    icon: 'shield' as const,
    title: 'Enrich with grounded AI',
    description:
      'With a live API, Gemini explanations are validated against AST lines and source evidence.',
  },
];

export function NewAnalysisView() {
  useDocumentTitle('New analysis');
  const { addAnalysis, openReport } = useApp();
  const [selectedId, setSelectedId] = useState(SAMPLE_CONTRACTS[0].id);
  const [resetNonce, setResetNonce] = useState(0);

  const selected =
    SAMPLE_CONTRACTS.find((sample) => sample.id === selectedId) ??
    SAMPLE_CONTRACTS[0];

  const handleComplete = (outcome: AnalysisOutcome) => {
    addAnalysis(outcome.analysis);
    openReport(outcome.analysis);
  };

  return (
    <>
      <PageHeader
        title="New analysis"
        description="Run a static and AI-assisted review of a .gno contract before it touches state on Gno.land."
      />

      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        <div className="lg:col-span-8">
          <AnalysisWorkspace
            key={`${selected.id}-${resetNonce}`}
            title="Contract analysis"
            description="Choose a sample contract or provide your own source. Nothing is executed."
            initialSource={selected.code}
            initialFilename={selected.filename}
            initialRealmPath={selected.realmPath}
            onComplete={handleComplete}
          />
        </div>

        <aside className="flex flex-col gap-gutter-lg lg:col-span-4">
          <Card className="flex flex-col gap-gutter-lg p-gutter-xl">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-lg text-on-surface">
                Sample contracts
              </h2>
              <Icon name="description" className="text-title-lg text-primary" />
            </div>
            <div className="flex flex-col gap-gutter-sm">
              {SAMPLE_CONTRACTS.map((sample) => {
                const risk = riskPresentation(sample.riskLevel);
                const active = sample.id === selected.id;

                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(sample.id);
                      setResetNonce((value) => value + 1);
                    }}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col gap-gutter-xs rounded-[8px] border p-gutter-md text-left transition-colors duration-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                      active
                        ? 'border-primary bg-surface-container'
                        : 'border-outline-variant bg-surface-container-low hover:border-outline hover:bg-surface-container',
                    )}
                  >
                    <span className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-title text-title-md text-on-surface">
                        {sample.title}
                      </span>
                      <Badge tone={risk.tone}>{risk.label}</Badge>
                    </span>
                    <span className="font-mono text-mono-sm text-outline">
                      {sample.filename}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {sample.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="flex flex-col gap-gutter-lg p-gutter-xl">
            <h2 className="font-title text-title-lg text-on-surface">
              Analysis pipeline
            </h2>
            <ol className="flex flex-col gap-gutter-md">
              {PIPELINE.map((step, index) => (
                <li key={step.title} className="flex gap-gutter-md">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container text-primary">
                    <Icon name={step.icon} className="text-title-md" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-label text-label-lg text-on-surface">
                      {index + 1}. {step.title}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {step.description}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="border-t border-outline-variant pt-gutter-sm font-body text-body-sm text-outline">
              Gemini enrichment requires a live backend configured in Settings.
              Without one, the app produces a local demo report.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
