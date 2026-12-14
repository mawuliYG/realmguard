import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import {
  formatAnalysisDate,
  formatTimestamp,
  riskPresentation,
  severityToRisk,
  truncateMiddle,
} from '@/lib/format';
import type { AnalysisRecord, Finding } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Tabs, type TabItem } from '@/components/ui/Tabs';

interface ReportModalProps {
  analysis: AnalysisRecord | null;
  open: boolean;
  onClose: () => void;
}

type ReportTab = 'findings' | 'functions' | 'metadata';

const sourceLabels: Record<Finding['source'], string> = {
  static: 'Static rule',
  ai: 'AI review',
  both: 'Static + AI',
};

export function ReportModal({ analysis, open, onClose }: ReportModalProps) {
  const [tab, setTab] = useState<ReportTab>('findings');
  const { status, copy } = useCopyToClipboard();
  const copied = status === 'copied';

  useEffect(() => {
    if (open) {
      setTab('findings');
    }
  }, [open, analysis?.id]);

  if (!analysis) {
    return null;
  }

  const risk = riskPresentation(analysis.riskLevel);
  const tabs: TabItem[] = [
    { id: 'findings', label: `Findings (${analysis.findings.length})` },
    { id: 'functions', label: `Functions (${analysis.functions.length})` },
    { id: 'metadata', label: 'Metadata' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Analysis report"
      description={
        <span className="flex flex-wrap items-center gap-x-gutter-sm gap-y-gutter-xs font-mono">
          <span className="text-on-surface">{analysis.filename}</span>
          <span aria-hidden="true">·</span>
          <span className="break-all">{analysis.realmPath}</span>
        </span>
      }
      size="xl"
      footer={
        <div className="flex flex-col gap-gutter-md">
          <p className="flex items-start gap-gutter-sm font-body text-body-sm text-outline">
            <Icon
              name="info"
              className="mt-0.5 text-title-md text-outline"
              aria-hidden="true"
            />
            <span>{analysis.disclaimer}</span>
          </p>
          <div className="flex flex-col-reverse gap-gutter-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-mono-sm text-outline">
              {truncateMiddle(analysis.fingerprint, 16, 8)}
            </span>
            <div className="flex flex-col-reverse gap-gutter-sm sm:flex-row">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button
                leadingIcon={copied ? 'check' : 'content_copy'}
                onClick={() => {
                  void copy(analysis.fingerprint);
                }}
              >
                {copied ? 'Copied' : 'Copy local fingerprint'}
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-gutter-xl">
        <section
          aria-label="Report summary"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge tone={risk.tone}>{risk.label} risk</Badge>
            <Badge tone={analysis.mode === 'api' ? 'primary' : 'neutral'}>
              {analysis.mode === 'api' ? 'Live API' : 'Demo analysis'}
            </Badge>
            <span className="font-body text-body-sm text-outline">
              {formatAnalysisDate(analysis.createdAt)}
            </span>
            <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm text-outline">
              <Icon name="verified" className="text-title-md text-success" />
              {analysis.metadata.analyzerVersion}
            </span>
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            {analysis.summary}
          </p>
          {analysis.mode === 'demo' ? (
            <div className="flex items-start gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container p-gutter-md">
              <Icon name="info" className="mt-0.5 text-title-md text-tertiary" />
              <p className="font-body text-body-sm text-on-surface-variant">
                This report was generated locally by the demo engine. Add a
                RealmGuard API URL in Settings to run the full static + Gemini
                pipeline.
              </p>
            </div>
          ) : null}
        </section>

        <Tabs
          items={tabs}
          value={tab}
          onChange={(value) => setTab(value as ReportTab)}
          ariaLabel="Report details"
          idPrefix="report"
          variant="underline"
        />

        <div
          id="report-panel-findings"
          role="tabpanel"
          aria-labelledby="report-tab-findings"
          hidden={tab !== 'findings'}
          className="flex flex-col gap-gutter-md"
        >
          {analysis.findings.length === 0 ? (
            <EmptyState
              icon="verified_user"
              title="No findings"
              description="The analyzer did not return any findings for this report."
            />
          ) : (
            analysis.findings.map((finding) => (
              <FindingCard key={finding.id} finding={finding} />
            ))
          )}
        </div>

        <div
          id="report-panel-functions"
          role="tabpanel"
          aria-labelledby="report-tab-functions"
          hidden={tab !== 'functions'}
        >
          {analysis.functions.length === 0 ? (
            <EmptyState
              icon="code"
              title="No functions found"
              description="The parser could not identify function declarations in this contract."
            />
          ) : (
            <div className="overflow-x-auto rounded-[8px] border border-outline-variant">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-outline-variant bg-surface-container">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Function
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Line
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Sensitivity
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant bg-surface-container-low">
                  {analysis.functions.map((fn) => (
                    <tr key={`${fn.name}-${fn.line}`}>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-mono text-mono-md text-on-surface">
                            {fn.name}()
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {fn.description}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {fn.line}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <Badge tone={fn.sensitive ? 'high' : 'neutral'}>
                          {fn.sensitive ? 'Sensitive' : 'Read-only'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          id="report-panel-metadata"
          role="tabpanel"
          aria-labelledby="report-tab-metadata"
          hidden={tab !== 'metadata'}
        >
          <dl className="grid grid-cols-1 gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-lg sm:grid-cols-2">
            <MetadataRow label="Analyzer version" value={analysis.metadata.analyzerVersion} />
            <MetadataRow
              label="AI enrichment"
              value={analysis.metadata.aiUsed ? 'Enabled' : 'Not used'}
            />
            <MetadataRow label="Report mode" value={analysis.mode === 'api' ? 'Live API' : 'Demo engine'} />
            <MetadataRow label="Generated" value={formatTimestamp(analysis.metadata.timestamp)} />
            <MetadataRow
              label="Parser errors"
              value={
                analysis.metadata.parserErrors.length > 0
                  ? analysis.metadata.parserErrors.join('; ')
                  : 'None'
              }
              className="sm:col-span-2"
            />
            <MetadataRow
              label={analysis.fingerprintAlgorithm
                ? `Local fingerprint (${analysis.fingerprintAlgorithm})`
                : 'Local fingerprint'}
              value={analysis.fingerprint}
              mono
              className="sm:col-span-2"
            />
          </dl>
          <p className="mt-gutter-sm text-body-sm text-outline">
            The registry assigns its own canonical report hash when a report is published.
            {analysis.fingerprintAlgorithm === 'FNV-1a 32-bit' && ' This local fingerprint uses a non-cryptographic checksum.'}
          </p>
        </div>
      </div>
    </Modal>
  );
}

function MetadataRow({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <dt className="font-label text-label-sm text-outline">{label}</dt>
      <dd
        className={cn(
          'break-words text-on-surface',
          mono ? 'font-mono text-mono-sm' : 'font-body text-body-md',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function FindingCard({ finding }: { finding: Finding }) {
  const risk = riskPresentation(severityToRisk(finding.severity));

  return (
    <article className="flex flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container p-gutter-lg">
      <header className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Badge tone={risk.tone}>{finding.severity}</Badge>
          <span className="font-label text-label-sm text-on-surface-variant">
            {sourceLabels[finding.source]}
          </span>
          <span className="font-label text-label-sm text-outline">
            {finding.id}
          </span>
          <span className="ml-auto font-label text-label-sm text-outline">
            Confidence: {finding.confidence}
          </span>
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <h3 className="font-title text-title-md text-on-surface">
            {finding.title}
          </h3>
          <span className="font-mono text-mono-sm text-outline">
            line {finding.line} · {finding.function}()
          </span>
        </div>
      </header>

      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-outline">Explanation</span>
          <p className="font-body text-body-md text-on-surface-variant">
            {finding.explanation}
          </p>
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-outline">Evidence</span>
          <pre className="overflow-x-auto rounded-sm border border-outline-variant bg-surface-container-lowest p-gutter-sm font-mono text-mono-sm whitespace-pre-wrap text-on-surface-variant">
            <code>{finding.evidence || 'No source evidence recorded.'}</code>
          </pre>
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-outline">
            Recommendation
          </span>
          <p className="font-body text-body-md text-on-surface-variant">
            {finding.recommendation}
          </p>
        </div>
      </div>
    </article>
  );
}
