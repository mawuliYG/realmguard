import { useId } from 'react';
import { useApp } from '@/app/AppProvider';
import { cn } from '@/lib/cn';
import { useAnalysisForm } from '@/hooks/useAnalysisForm';
import { formatBytes } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Textarea } from '@/components/ui/Textarea';
import { UploadDropzone } from '@/components/ui/UploadDropzone';
import { Icon } from '@/components/ui/Icon';
import type { AnalysisOutcome, InputMode } from '@/types';

const SOURCE_TABS: TabItem[] = [
  { id: 'paste', label: 'Paste code' },
  { id: 'upload', label: 'Upload .gno' },
];

interface AnalysisWorkspaceProps {
  title?: string;
  description?: string;
  initialSource?: string;
  initialFilename?: string;
  initialRealmPath?: string;
  onComplete?: (outcome: AnalysisOutcome) => void;
}

export function AnalysisWorkspace({
  title = 'Main Analysis Workspace',
  description = 'Paste contract code or upload a .gno file (100 KB / 5,000 lines max, backend defaults).',
  initialSource,
  initialFilename,
  initialRealmPath,
  onComplete,
}: AnalysisWorkspaceProps) {
  const { settings } = useApp();
  const headingId = useId();
  const form = useAnalysisForm({
    initialSource,
    initialFilename,
    initialRealmPath,
    settings,
    onComplete,
  });

  const statusTone =
    form.status === 'error'
      ? 'text-error'
      : form.status === 'success'
        ? 'text-success'
        : form.status === 'running'
          ? 'text-primary'
          : 'text-on-surface-variant';

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-gutter-lg rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl"
    >
      <div className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <h2
            id={headingId}
            className="font-title text-title-lg text-on-surface"
          >
            {title}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {description}
          </p>
        </div>
        <Tabs
          items={SOURCE_TABS}
          value={form.mode}
          onChange={(value) => form.setMode(value as InputMode)}
          ariaLabel="Contract input method"
          idPrefix="source-input"
        />
      </div>

      <div
        id="source-input-panel-paste"
        role="tabpanel"
        aria-labelledby="source-input-tab-paste"
        hidden={form.mode !== 'paste'}
      >
        <Textarea
          label="Contract source (.gno)"
          labelAction={
            <span className="font-mono text-mono-sm text-outline">
              {form.filename}
            </span>
          }
          value={form.source}
          onChange={(event) => form.setSource(event.target.value)}
          rows={8}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          disabled={form.isRunning}
          error={form.mode === 'paste' ? form.inputError ?? undefined : undefined}
        />
      </div>

      <div
        id="source-input-panel-upload"
        role="tabpanel"
        aria-labelledby="source-input-tab-upload"
        hidden={form.mode !== 'upload'}
        className="flex flex-col gap-gutter-sm"
      >
        <UploadDropzone
          onFile={(file) => {
            void form.handleFile(file);
          }}
          fileName={form.uploadedFile?.name}
          error={form.mode === 'upload' ? form.inputError : undefined}
          disabled={form.isRunning}
        />
        {form.uploadedFile ? (
          <div className="flex items-center justify-between gap-gutter-md font-body text-body-sm text-on-surface-variant">
            <span className="inline-flex items-center gap-gutter-xs">
              <Icon name="description" className="text-title-md text-outline" />
              {form.uploadedFile.lines} lines · {formatBytes(form.uploadedFile.size)}
            </span>
            <button
              type="button"
              onClick={form.clearFile}
              disabled={form.isRunning}
              className="font-label text-label-sm text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-50"
            >
              Remove file
            </button>
          </div>
        ) : null}
      </div>

      <Input
        label="Realm path (where supported)"
        leadingIcon="link"
        value={form.realmPath}
        onChange={(event) => form.setRealmPath(event.target.value)}
        placeholder="gno.land/r/demo/boards"
        disabled={form.isRunning}
        hint="Fetches deployed realm source directly from Gno.land RPC when available."
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />

      <div className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-gutter-xs">
          <span
            id="analysis-status"
            aria-live="polite"
            className={cn('font-body text-body-sm', statusTone)}
          >
            {form.statusMessage}
          </span>
          {form.notice ? (
            <span className="font-body text-body-sm text-warning" role="status">
              {form.notice}
            </span>
          ) : null}
        </div>
        <Button
          onClick={() => {
            void form.startAnalysis();
          }}
          isLoading={form.isRunning}
          leadingIcon="shield"
          className="shrink-0"
        >
          Start Analysis
        </Button>
      </div>
    </section>
  );
}
