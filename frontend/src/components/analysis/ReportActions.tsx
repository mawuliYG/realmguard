import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ApiError, REANALYZE, askQuestion, canPublishLocally,
  currentAnalysisBackend, fetchCapabilities, publishReport,
} from '@/lib/api-client';
import type { AnalysisRecord, BackendCapabilities, Publication } from '@/types';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { RegistryLookup, registryContext } from '@/components/analysis/RegistryLookup';

export function ReportActions({ analysis, apiBaseUrl, onPublication }: {
  analysis: AnalysisRecord;
  apiBaseUrl: string;
  onPublication: (publication: Publication | undefined) => void;
}) {
  const backend = currentAnalysisBackend(analysis, apiBaseUrl);
  const endpoint = backend?.apiBaseUrl;
  const [capabilities, setCapabilities] = useState<BackendCapabilities>();
  const [capabilityError, setCapabilityError] = useState('');
  const [checking, setChecking] = useState(Boolean(endpoint));
  const [busy, setBusy] = useState<'explain' | 'publish'>();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [explainError, setExplainError] = useState('');
  const [publishError, setPublishError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const tokenInput = useRef<HTMLInputElement>(null);
  const attachTokenInput = useCallback((input: HTMLInputElement | null) => {
    tokenInput.current = input;
    if (!input) return;
    return () => {
      input.value = '';
      tokenInput.current = null;
    };
  }, []);
  const matching = backend && capabilities?.instanceId === backend.instanceId;
  const canPublish = Boolean(matching && canPublishLocally(backend.apiBaseUrl, capabilities));
  const publication = analysis.publication;

  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    void fetchCapabilities(endpoint, controller.signal)
      .then((value) => { if (!controller.signal.aborted) setCapabilities(value); })
      .catch(() => {
        if (!controller.signal.aborted) setCapabilityError('Backend capabilities unavailable. Reopen the report to retry.');
      })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => () => operation.current?.abort(), []);

  async function refreshBackend(signal: AbortSignal) {
    if (!backend) throw new ApiError(REANALYZE, 404);
    let fresh: BackendCapabilities;
    try {
      fresh = await fetchCapabilities(backend.apiBaseUrl, signal);
    } catch {
      if (!signal.aborted) {
        setCapabilities(undefined);
        setCapabilityError('Backend capabilities unavailable. Reopen the report to retry.');
      }
      throw new ApiError('Backend capabilities unavailable. Reopen the report to retry.', 0);
    }
    if (!signal.aborted) setCapabilities(fresh);
    if (fresh.instanceId !== backend.instanceId) throw new ApiError(REANALYZE, 404);
    return fresh;
  }

  async function explain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!backend || !matching || operation.current || !question.trim()) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy('explain');
    setExplainError('');
    setAnswer('');
    try {
      await refreshBackend(controller.signal);
      if (controller.signal.aborted) return;
      const response = await askQuestion(backend.apiBaseUrl, backend.analysisId, question.trim(), controller.signal);
      if (!controller.signal.aborted) setAnswer(response.answer);
    } catch (error) {
      if (controller.signal.aborted) return;
      setExplainError(error instanceof ApiError && error.status === 404
        ? `Analysis missing or expired. ${REANALYZE}`
        : 'Could not get an AI answer. Check backend availability and try again.');
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmOpen || !backend || !canPublish || publication || operation.current) return;
    const input = tokenInput.current;
    const token = input?.value ?? '';
    if (input) input.value = '';
    setConfirmOpen(false);
    if (!token.trim()) {
      setPublishError('Enter an operator token to publish.');
      return;
    }
    setPublishError('');
    const controller = new AbortController();
    operation.current = controller;
    setBusy('publish');
    let submittedRequest = false;
    try {
      const fresh = await refreshBackend(controller.signal);
      if (controller.signal.aborted) return;
      if (!canPublishLocally(backend.apiBaseUrl, fresh)) {
        setPublishError('Publish is unavailable. A configured, loopback local registry is required.');
        return;
      }
      submittedRequest = true;
      onPublication({ status: 'uncertain' });
      const receipt = await publishReport(backend, fresh, token);
      onPublication({ status: 'submitted', receipt, registry: fresh.registry });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (submittedRequest && [400, 401, 403, 404, 413, 429].includes(status)) onPublication(undefined);
      if (!controller.signal.aborted) {
        if (status === 404) setPublishError(`Analysis missing, expired, or Publish route unavailable. ${REANALYZE}`);
        else if (status === 401) setPublishError('Publish authorization was rejected.');
        else if (status === 403) setPublishError('Publishing is disabled on this backend.');
        else if (!submittedRequest) setPublishError('Could not check backend capabilities. No publish request was sent.');
        else if ([400, 413, 429].includes(status)) setPublishError('The backend rejected the Publish request.');
        // All other outcomes keep the reconciliation state.
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  return (
    <div className="grid gap-gutter-lg">
      <section className="grid gap-gutter-sm" aria-label="Ask AI">
        <h3 className="font-title text-title-md">Ask AI</h3>
        {checking && <p role="status">Checking backend capabilities…</p>}
        {!backend && <p>{analysis.mode === 'api' ? REANALYZE : 'Ask AI and Publish are unavailable for demo and sample reports.'}</p>}
        {capabilityError && <p role="alert">{capabilityError}</p>}
        {backend && capabilities && !matching && <p role="alert">{REANALYZE}</p>}
        {matching && (
          <>
            <p>Backend AI mode: {capabilities.aiMode === 'mock' ? 'Mock AI' : 'Gemini configured'}.</p>
            <form onSubmit={(event) => { void explain(event); }} className="grid gap-gutter-sm">
              <Textarea label="Follow-up question" rows={3} value={question}
                onChange={(event) => setQuestion(event.target.value)} disabled={Boolean(busy)} />
              <Button type="submit" disabled={Boolean(busy) || !question.trim()}>
                {busy === 'explain' ? 'Asking…' : 'Ask AI'}
              </Button>
            </form>
            {answer && <p role="status" className="whitespace-pre-wrap">{answer}</p>}
          </>
        )}
        {explainError && <p role="alert" className="text-error">{explainError}</p>}
      </section>

      {backend && (
        <section aria-label="Publish report" className="grid gap-gutter-sm">
          <h3 className="font-title text-title-md">Publish report</h3>
          {matching && <p>{registryContext(capabilities.registry)}</p>}
          {!canPublish && !publication && <p>Publish requires an enabled local registry on a loopback API endpoint.</p>}
          {canPublish && !publication && !confirmOpen && (
            <Button variant="secondary" disabled={Boolean(busy)} onClick={() => setConfirmOpen(true)}>Publish report</Button>
          )}
          {confirmOpen && canPublish && !publication && (
            <form className="grid gap-gutter-sm" onSubmit={(event) => { void publish(event); }}>
              <p>Confirm that you want to submit a transaction to the controlled local registry.</p>
              <label>Operator token
                <input ref={attachTokenInput} type="password" required autoComplete="off"
                  className="ml-gutter-sm rounded-md border border-outline-variant p-gutter-xs" />
              </label>
              <div className="flex gap-gutter-sm">
                <Button type="submit" disabled={Boolean(busy)}>Confirm local publish</Button>
                <Button variant="secondary" onClick={() => setConfirmOpen(false)}>Cancel</Button>
              </div>
            </form>
          )}
          {publishError && <p role="alert" className="text-error">{publishError}</p>}
          {busy === 'publish' && <p role="status">Submitting to the local registry…</p>}
          {publication?.status === 'uncertain' && busy !== 'publish' && (
            <p role="status">Transaction outcome unknown. Check the local node and signer history before retrying. If you recover the canonical report hash, look it up below.</p>
          )}
          {publication?.status === 'submitted' && (
            <div className="grid gap-gutter-sm">
              <p role="status">Transaction submitted. Registry lookup is available below. Transaction confirmation is unavailable from this API.</p>
              <p>{registryContext(publication.registry)}</p>
              <dl className="grid gap-gutter-xs break-all font-mono text-mono-sm">
                <div><dt>Canonical report hash</dt><dd>{publication.receipt.reportHash}</dd></div>
                <div><dt>Canonical source hash</dt><dd>{publication.receipt.sourceHash}</dd></div>
                <div><dt>Transaction hash</dt><dd>{publication.receipt.txHash}</dd></div>
              </dl>
              <RegistryLookup apiBaseUrl={backend.apiBaseUrl} expected={publication} />
            </div>
          )}
        </section>
      )}

      <section className="grid gap-gutter-sm" aria-label="Standalone registry verification">
        <h3 className="font-title text-title-md">Look up a canonical report hash</h3>
        <RegistryLookup apiBaseUrl={apiBaseUrl} />
      </section>
    </div>
  );
}
