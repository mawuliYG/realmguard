import { useState, type FormEvent } from 'react';
import { useApp } from '@/app/AppProvider';
import { useToast } from '@/app/ToastProvider';
import { NETWORK_LABELS } from '@/data/mock-data';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { fetchCapabilities, fetchHealth, normalizeBaseUrl } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import type { Network } from '@/types';

type TestState =
  | { status: 'idle'; message: string }
  | { status: 'testing'; message: string }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

const NETWORK_OPTIONS: Array<{
  id: Network;
  title: string;
  description: string;
}> = [
  {
    id: 'testnet',
    title: 'Testnet 4',
    description: 'Display preference for Testnet.',
  },
  {
    id: 'mainnet',
    title: 'Mainnet',
    description: 'Display preference for Mainnet.',
  },
];

function validateBaseUrl(value: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'Use an http:// or https:// API URL.';
    }

    return null;
  } catch {
    return 'Enter a valid API origin, for example http://localhost:8080.';
  }
}

export function SettingsView() {
  useDocumentTitle('Settings');
  const { settings, updateSettings, network, analyses, resetAnalyses } = useApp();
  const { toast } = useToast();
  const [baseUrl, setBaseUrl] = useState(settings.apiBaseUrl);
  const [fallbackToDemo, setFallbackToDemo] = useState(settings.fallbackToDemo);
  const [testState, setTestState] = useState<TestState>({
    status: 'idle',
    message: '',
  });

  const urlError = validateBaseUrl(baseUrl);
  const isDirty =
    baseUrl !== settings.apiBaseUrl ||
    fallbackToDemo !== settings.fallbackToDemo;
  const isTesting = testState.status === 'testing';
  const modeLabel = settings.apiBaseUrl ? 'Live API' : 'Demo mode';

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (urlError) {
      return;
    }

    const normalized = normalizeBaseUrl(baseUrl);
    setBaseUrl(normalized);
    updateSettings({
      apiBaseUrl: normalized,
      fallbackToDemo,
    });
    toast(
      normalized
        ? 'API endpoint saved. Live analyses will use this backend.'
        : 'Running in local demo mode.',
      { tone: 'success' },
    );
  };

  const handleTestConnection = async () => {
    if (urlError) {
      setTestState({ status: 'error', message: urlError });
      return;
    }

    if (!baseUrl.trim()) {
      setTestState({
        status: 'error',
        message: 'Add an API URL before testing the connection.',
      });
      return;
    }

    setTestState({ status: 'testing', message: 'Contacting backend…' });

    try {
      const health = await fetchHealth(baseUrl);
      const capabilities = await fetchCapabilities(baseUrl).catch(() => undefined);
      const aiMode = capabilities?.aiMode === 'mock' ? 'Mock AI'
        : capabilities?.aiMode === 'gemini' ? 'Gemini configured' : 'AI mode unavailable';
      setTestState({
        status: 'success',
        message: `RealmGuard v${health.version} reachable · ${aiMode} · AI health ${health.gemini} · Gno RPC ${health.gnoRpc}.`,
      });
    } catch (error) {
      setTestState({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'The backend could not be reached.',
      });
    }
  };

  const handleNetworkChange = (next: Network) => {
    if (next === network) {
      return;
    }

    updateSettings({ network: next });
    toast(`Network preference saved as ${NETWORK_LABELS[next]}.`, { tone: 'info' });
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Control the analysis endpoint, target network, and local report data used by this workspace."
      />

      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        <div className="flex flex-col gap-gutter-xl lg:col-span-8">
          <Card className="flex flex-col gap-gutter-lg p-gutter-xl">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-lg text-on-surface">
                  Analysis API
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Requests are sent directly from this browser. Enable CORS for
                  this origin on the backend.
                </p>
              </div>
              <Badge tone={settings.apiBaseUrl ? 'primary' : 'neutral'}>
                {modeLabel}
              </Badge>
            </div>

            <form className="flex flex-col gap-gutter-lg" onSubmit={handleSave}>
              <Input
                label="API base URL"
                leadingIcon="link"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="http://localhost:8080"
                autoComplete="url"
                spellCheck={false}
                error={urlError ?? undefined}
                hint="Leave empty to use the deterministic local demo engine. Do not include a trailing /api."
              />

              <Switch
                checked={fallbackToDemo}
                onCheckedChange={setFallbackToDemo}
                label="Fall back to demo data"
                description="If a live request fails, show a locally generated demo report instead of an error."
              />

              <div className="flex flex-col gap-gutter-sm border-t border-outline-variant pt-gutter-md">
                <div className="flex flex-col-reverse gap-gutter-sm sm:flex-row sm:items-center sm:justify-between">
                  <Button
                    type="button"
                    variant="secondary"
                    leadingIcon="sync"
                    onClick={() => {
                      void handleTestConnection();
                    }}
                    isLoading={isTesting}
                  >
                    Test connection
                  </Button>
                  <div className="flex flex-col-reverse gap-gutter-sm sm:flex-row">
                    {baseUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setBaseUrl('');
                          setFallbackToDemo(true);
                        }}
                      >
                        Use demo mode
                      </Button>
                    ) : null}
                    <Button
                      type="submit"
                      leadingIcon="save"
                      disabled={!isDirty || Boolean(urlError)}
                    >
                      Save changes
                    </Button>
                  </div>
                </div>
                {testState.status !== 'idle' ? (
                  <p
                    role="status"
                    aria-live="polite"
                    className={cn(
                      'flex items-start gap-gutter-sm font-body text-body-sm',
                      testState.status === 'success' && 'text-success',
                      testState.status === 'error' && 'text-error',
                      testState.status === 'testing' && 'text-on-surface-variant',
                    )}
                  >
                    {testState.status === 'testing' ? (
                      <Icon
                        name="progress_activity"
                        className="mt-0.5 animate-spin text-title-md"
                      />
                    ) : (
                      <Icon
                        name={
                          testState.status === 'success' ? 'check_circle' : 'error'
                        }
                        className="mt-0.5 text-title-md"
                      />
                    )}
                    {testState.message}
                  </p>
                ) : null}
              </div>
            </form>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-lg text-on-surface">
                  Network preference
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  This display preference does not change the backend registry.
                </p>
              </div>
              <Icon name="public" className="text-title-lg text-primary" />
            </div>
            <div
              className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-2"
              role="radiogroup"
              aria-label="Network preference"
            >
              {NETWORK_OPTIONS.map((option) => {
                const active = option.id === network;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleNetworkChange(option.id)}
                    className={cn(
                      'flex flex-col gap-gutter-xs rounded-[8px] border p-gutter-md text-left transition-colors duration-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                      active
                        ? 'border-primary bg-surface-container'
                        : 'border-outline-variant bg-surface-container-low hover:border-outline hover:bg-surface-container',
                    )}
                  >
                    <span className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-title text-title-md text-on-surface">
                        {option.title}
                      </span>
                      <span
                        className={cn(
                          'flex h-4 w-4 items-center justify-center rounded-full border',
                          active
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-outline',
                        )}
                        aria-hidden="true"
                      >
                        {active ? (
                          <Icon name="check" className="text-[11px]" />
                        ) : null}
                      </span>
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <h2 className="font-title text-title-lg text-on-surface">
              Local data
            </h2>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-body-md text-on-surface">
                {analyses.length} session{' '}
                {pluralize(analyses.length, 'analysis', 'analyses')}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Settings persist in this browser. Session analyses live in
                memory and reset when the page is reloaded.
              </span>
            </div>
            <div className="flex flex-wrap gap-gutter-sm border-t border-outline-variant pt-gutter-md">
              <Button
                variant="secondary"
                leadingIcon="restart_alt"
                onClick={() => {
                  resetAnalyses();
                  toast('Analysis history restored to the demo reports.', {
                    tone: 'success',
                  });
                }}
              >
                Restore demo history
              </Button>
            </div>
          </Card>
        </div>

        <aside className="flex flex-col gap-gutter-lg lg:col-span-4">
          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-lg text-on-surface">
                Appearance
              </h2>
              <Icon name="settings" className="text-title-lg text-primary" />
            </div>
            <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
              <span className="font-label text-label-md text-on-surface-variant">
                Theme
              </span>
              <span className="flex items-center gap-gutter-xs font-label text-label-sm text-on-surface">
                <Icon name="lock" className="text-title-md text-outline" />
                RealmGuard dark
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              The security dashboard is dark-only by design. Motion honors the
              operating system&apos;s reduced-motion preference.
            </p>
          </Card>

          <Card className="flex flex-col gap-gutter-md p-gutter-xl">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-lg text-on-surface">
                Session posture
              </h2>
              <Icon name="verified" className="text-title-lg text-primary" />
            </div>
            <ul className="flex flex-col gap-gutter-sm font-body text-body-sm text-on-surface-variant">
              <li className="flex items-start gap-gutter-sm">
                <Icon name="lock" className="mt-0.5 text-title-md text-outline" />
                The Gemini credential stays on the backend. The local Publish operator token is entered only for that action.
              </li>
              <li className="flex items-start gap-gutter-sm">
                <Icon name="code" className="mt-0.5 text-title-md text-outline" />
                Submitted .gno source is parsed, never executed.
              </li>
              <li className="flex items-start gap-gutter-sm">
                <Icon name="info" className="mt-0.5 text-title-md text-outline" />
                Findings are not a substitute for a formal audit.
              </li>
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
