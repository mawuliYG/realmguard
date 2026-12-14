import {
  ANALYZER_RULES,
  DOCUMENTED_ENDPOINTS,
} from '@/data/mock-data';
import { DISCLAIMER_TEXT } from '@/constants/analysis';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { riskPresentation, severityToRisk } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

const STEPS: Array<{ icon: IconName; title: string; body: string }> = [
  {
    icon: 'upload_file',
    title: 'Submit source',
    body: 'Paste .gno code, upload a source file, or supply a realm path where the backend can resolve it.',
  },
  {
    icon: 'code',
    title: 'Parse safely',
    body: 'The Go backend builds a Gno AST and extracts functions, imports, and state access without executing code.',
  },
  {
    icon: 'troubleshoot',
    title: 'Run static checks',
    body: 'Deterministic rules RG-001 through RG-006 rank risk and assign stable finding IDs with line numbers.',
  },
  {
    icon: 'verified',
    title: 'Ground AI output',
    body: 'Gemini explanations must cite an AST line and a real source substring. Invalid findings are dropped.',
  },
];

const SUPPORTED_INPUTS = [
  { icon: 'description' as const, label: 'Paste .gno source' },
  { icon: 'upload_file' as const, label: 'Upload a .gno file up to 100 KB / 5,000 lines (backend defaults)' },
  { icon: 'link' as const, label: 'Realm path metadata (UI only; current backend analyze API accepts source/filename)' },
];

export function DocumentationView() {
  useDocumentTitle('Documentation');

  return (
    <>
      <PageHeader
        title="Documentation"
        description="How RealmGuard turns raw .gno source into a grounded, verifiable security report."
      />

      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        <div className="flex flex-col gap-gutter-xl lg:col-span-8">
          <Card className="flex flex-col gap-gutter-lg p-gutter-xl">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-on-surface">
                How a report is produced
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Every stage is read-only and runs before anything is published
                on-chain.
              </p>
            </div>
            <ol className="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="flex flex-col gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container p-gutter-md"
                >
                  <span className="flex items-center justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                      <Icon name={step.icon} className="text-title-md" />
                    </span>
                    <span className="font-mono text-mono-sm text-outline tabular-nums">
                      0{index + 1}
                    </span>
                  </span>
                  <span className="font-title text-title-md text-on-surface">
                    {step.title}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {step.body}
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-on-surface">
                Static analyzer rules
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                The rule engine is deterministic; AI enrichment never adds a
                finding at a line that the parser did not observe.
              </p>
            </div>
            <ul className="divide-y divide-outline-variant">
              {ANALYZER_RULES.map((rule) => {
                const risk = riskPresentation(severityToRisk(rule.severity));

                return (
                  <li
                    key={rule.id}
                    className="flex flex-col gap-gutter-xs py-gutter-md first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:gap-gutter-md"
                  >
                    <span className="w-16 shrink-0 font-mono text-mono-sm text-primary">
                      {rule.id}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="font-title text-title-md text-on-surface">
                          {rule.title}
                        </span>
                        <Badge tone={risk.tone}>{risk.label}</Badge>
                      </span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {rule.summary}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-on-surface">
                API contract
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Point the frontend at any RealmGuard backend with{' '}
                <span className="font-mono text-mono-sm text-on-surface">
                  VITE_API_BASE_URL
                </span>{' '}
                or from Settings.
              </p>
            </div>
            <ul className="flex flex-col gap-gutter-xs">
              {DOCUMENTED_ENDPOINTS.map((endpoint) => (
                <li
                  key={`${endpoint.method}-${endpoint.path}`}
                  className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md sm:flex-row sm:items-center sm:justify-between sm:gap-gutter-md"
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-gutter-sm">
                    <span className="rounded-sm bg-surface-container-high px-gutter-sm py-0.5 font-mono text-mono-sm text-primary">
                      {endpoint.method}
                    </span>
                    <code className="break-all font-mono text-mono-sm text-on-surface">
                      {endpoint.path}
                    </code>
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant sm:max-w-[50%] sm:text-right">
                    {endpoint.description}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <aside className="flex flex-col gap-gutter-lg lg:col-span-4">
          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <h2 className="font-title text-title-lg text-on-surface">
              Supported inputs
            </h2>
            <ul className="flex flex-col gap-gutter-sm">
              {SUPPORTED_INPUTS.map((input) => (
                <li
                  key={input.label}
                  className="flex items-center gap-gutter-sm font-body text-body-sm text-on-surface-variant"
                >
                  <Icon name={input.icon} className="text-title-md text-primary" />
                  {input.label}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-lg text-on-surface">
                Grounding rules
              </h2>
              <Icon name="lock" className="text-title-lg text-primary" />
            </div>
            <ul className="flex flex-col gap-gutter-sm font-body text-body-sm text-on-surface-variant">
              <li>Submitted code is parsed, never executed.</li>
              <li>
                AI output is decoded strictly and cross-checked against source
                lines.
              </li>
              <li>
                A failed AI call falls back to static-only analysis instead of
                blocking the report.
              </li>
              <li>On-chain publication is optional and opt-in.</li>
            </ul>
          </Card>

          <div className="flex items-start gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl">
            <Icon name="info" className="mt-0.5 text-title-md text-warning" />
            <p className="font-body text-body-sm text-on-surface-variant">
              {DISCLAIMER_TEXT}
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
