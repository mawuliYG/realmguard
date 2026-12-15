import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReportActions } from '@/components/analysis/ReportActions';
import { RegistryLookup } from '@/components/analysis/RegistryLookup';
import { AnalysisTable } from '@/components/dashboard/AnalysisTable';
import { MetricsGrid } from '@/components/dashboard/MetricsGrid';
import { MOCK_ANALYSES } from '@/data/mock-data';
import { fetchCapabilities, publishReport, verifyReport } from '@/lib/api-client';
import type { AnalysisRecord, BackendCapabilities, Publication, VerifyResponse } from '@/types';

const base = 'http://127.0.0.1:8080';
const token = 'synthetic-operator-input-test-only';
const reportHash = 'a'.repeat(64);
const sourceHash = 'b'.repeat(64);
const txHash = 'c'.repeat(64);
const caps: BackendCapabilities = {
  instanceId: 'instance-one',
  aiMode: 'mock',
  registry: { enabled: true, publishEnabled: true, environment: 'local', realmPath: 'gno.land/r/dev/report_registry' },
};
const analysis: AnalysisRecord = {
  ...MOCK_ANALYSES[0],
  sample: undefined,
  mode: 'api',
  id: 'backend-analysis',
  backend: { analysisId: 'backend-analysis', apiBaseUrl: base, instanceId: caps.instanceId },
};
const receipt = {
  txHash, reportHash, sourceHash, network: 'testnet', explorerUrl: 'https://example.invalid/tx',
};
const found: VerifyResponse = {
  found: true, reportHash, sourceHash, analyzerVersion: '1.0', riskClassification: 'INFO',
  publisher: 'g1test-publisher', publishedAt: 42,
};
const missing: VerifyResponse = {
  found: false, reportHash: '', sourceHash: '', analyzerVersion: '', riskClassification: '', publisher: '', publishedAt: 0,
};

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockRequests(overrides: (path: string, init: RequestInit) => Response | Promise<Response> | undefined = () => undefined) {
  const fetchMock = vi.fn((url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    return Promise.resolve(overrides(path, init) ?? (
      path === '/api/capabilities' ? json(caps) :
      path === '/api/explain' ? json({ answer: 'Mock answer' }) :
      path === '/api/registry/publish' ? json(receipt) :
      path === `/api/registry/verify/${reportHash}` ? json(found) :
      json({ error: 'unexpected mock route' }, 404)
    ));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function Actions({ report = analysis, endpoint = base }: { report?: AnalysisRecord; endpoint?: string }) {
  const [publication, setPublication] = useState<Publication>();
  return <ReportActions analysis={{ ...report, publication }} apiBaseUrl={endpoint} onPublication={setPublication} />;
}

function requestTo(mock: ReturnType<typeof mockRequests>, path: string) {
  return mock.mock.calls.filter(([url]) => new URL(url).pathname === path);
}

function enterQuestion(value = 'What should I check?') {
  fireEvent.change(screen.getByLabelText('Follow-up question'), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));
}

async function openPublish() {
  fireEvent.click(await screen.findByRole('button', { name: 'Publish report' }));
  const input = screen.getByLabelText('Operator token');
  fireEvent.change(input, { target: { value: token } });
  return input;
}

describe('backend capabilities and provenance', () => {
  it('validates the full capability snapshot and rejects malformed fields', async () => {
    mockRequests();
    await expect(fetchCapabilities(base)).resolves.toEqual(caps);
    for (const response of [
      { ...caps, instanceId: '' },
      { ...caps, aiMode: 'live' },
      { ...caps, registry: { ...caps.registry, enabled: 'true' } },
      { ...caps, registry: { ...caps.registry, publishEnabled: 1 } },
      { ...caps, registry: { ...caps.registry, environment: 'devnet' } },
      { ...caps, registry: { ...caps.registry, realmPath: undefined } },
    ]) {
      mockRequests(() => json(response));
      await expect(fetchCapabilities(base)).rejects.toMatchObject({ malformed: true });
    }
  });

  it.each([
    { report: analysis, endpoint: 'http://localhost:9999' },
    { report: { ...analysis, backend: undefined }, endpoint: base },
    { report: { ...analysis, mode: 'demo' as const, backend: undefined }, endpoint: base },
    { report: { ...analysis, mode: 'demo' as const, id: 'demo-fallback', backend: undefined }, endpoint: base },
    { report: MOCK_ANALYSES[0], endpoint: base },
  ])('blocks cache-dependent actions without usable provenance ($report.id, $endpoint)', ({ report, endpoint }) => {
    const mock = mockRequests();
    render(<Actions report={report} endpoint={endpoint} />);
    expect(screen.queryByRole('button', { name: 'Ask AI' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish report' })).not.toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });

  it('requires reanalysis if the instance changes before Explain', async () => {
    let checks = 0;
    const mock = mockRequests((path) => path === '/api/capabilities'
      ? json({ ...caps, instanceId: ++checks === 1 ? caps.instanceId : 'new-instance' }) : undefined);
    render(<Actions />);
    await screen.findByText('Backend AI mode: Mock AI.');
    enterQuestion();
    expect(await screen.findByText(/Analysis missing or expired/)).toHaveTextContent('Reanalyze');
    expect(requestTo(mock, '/api/explain')).toHaveLength(0);
  });

  it('fails closed on missing capabilities', async () => {
    const mock = mockRequests((path) => path === '/api/capabilities' ? json(null, 404) : undefined);
    render(<Actions />);
    await screen.findByText(/Backend capabilities unavailable/);
    expect(screen.queryByRole('button', { name: 'Ask AI' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish report' })).not.toBeInTheDocument();
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
  });
});

describe('Explain', () => {
  it('displays mock mode and sends the original analysis ID and question', async () => {
    const mock = mockRequests();
    render(<Actions />);
    await screen.findByText('Backend AI mode: Mock AI.');
    enterQuestion('  Check this finding  ');
    expect(await screen.findByText('Mock answer')).toBeInTheDocument();
    const [[, init]] = requestTo(mock, '/api/explain');
    expect(JSON.parse(String(init.body))).toEqual({ analysisId: analysis.id, question: 'Check this finding' });
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
  });

  it.each([404, 502])('preserves the question and shows guidance after Explain HTTP %i', async (status) => {
    mockRequests((path) => {
      if (path === '/api/explain') return json({ error: 'backend diagnostic' }, status);
      if (path === '/api/capabilities') return json({ ...caps, aiMode: 'gemini' });
    });
    render(<Actions />);
    await screen.findByText('Backend AI mode: Gemini configured.');
    enterQuestion();
    expect(await screen.findByRole('alert')).toHaveTextContent(status === 404 ? 'Reanalyze' : 'Could not get an AI answer');
    expect(screen.getByLabelText('Follow-up question')).toHaveValue('What should I check?');
    expect(screen.queryByText('Mock answer')).not.toBeInTheDocument();
  });
});

describe('local Publish', () => {
  it('requires explicit confirmation, clears the token, and separates submission from lookup', async () => {
    const mock = mockRequests();
    render(<Actions />);
    const firstInput = await openPublish();
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(firstInput).not.toBeInTheDocument();
    expect(firstInput).toHaveValue('');
    const input = await openPublish();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm local publish' }));
    expect(input).not.toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(await screen.findByText(/Transaction submitted/)).toBeInTheDocument();
    expect(screen.getAllByText(/Local gnodev/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Public Testnet/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Registry record matches/)).not.toBeInTheDocument();
    const [[, init]] = requestTo(mock, '/api/registry/publish');
    expect(init).toMatchObject({ method: 'POST', redirect: 'error', credentials: 'omit' });
    expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${token}`);
    expect(JSON.parse(String(init.body))).toEqual({ analysisId: analysis.id });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Check submitted report' }));
    expect(await screen.findByText('Registry record matches the submitted hashes.')).toBeInTheDocument();
    const [[, verifyInit]] = requestTo(mock, `/api/registry/verify/${reportHash}`);
    expect(new Headers(verifyInit.headers).has('Authorization')).toBe(false);
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(1);
  });

  it('does not dispatch Publish when the report closes during the capability check', async () => {
    let checks = 0;
    let finishCheck: ((response: Response) => void) | undefined;
    const mock = mockRequests((path) => {
      if (path === '/api/capabilities' && ++checks === 2) {
        return new Promise<Response>((resolve) => { finishCheck = resolve; });
      }
    });
    const { unmount } = render(<Actions />);
    await openPublish();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm local publish' }));
    await waitFor(() => expect(finishCheck).toBeDefined());
    unmount();
    await act(async () => { finishCheck!(json(caps)); });
    await waitFor(() => expect(requestTo(mock, '/api/capabilities').at(-1)?.[1].signal?.aborted).toBe(true));
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
  });

  it('requires reanalysis if the instance changes before Publish', async () => {
    let checks = 0;
    const mock = mockRequests((path) => path === '/api/capabilities'
      ? json({ ...caps, instanceId: ++checks === 1 ? caps.instanceId : 'new-instance' }) : undefined);
    render(<Actions />);
    await openPublish();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm local publish' }));
    expect(await screen.findByText(/Analysis missing, expired/)).toHaveTextContent('Reanalyze');
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
  });

  it('does not retry a dropped Publish connection', async () => {
    const mock = mockRequests((path) => path === '/api/registry/publish'
      ? Promise.reject(new TypeError('network dropped')) : undefined);
    render(<Actions />);
    await openPublish();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm local publish' }));
    expect(await screen.findByText(/Transaction outcome unknown/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish report' })).not.toBeInTheDocument();
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(1);
  });

  it.each([401, 403, 404, 502])('handles Publish HTTP %i without reflecting the response body', async (status) => {
    mockRequests((path) => path === '/api/registry/publish' ? json({ error: token }, status) : undefined);
    render(<Actions />);
    await openPublish();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm local publish' }));
    if (status === 502) {
      expect(await screen.findByText(/Transaction outcome unknown/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Publish report' })).not.toBeInTheDocument();
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent(
        status === 401 ? 'authorization was rejected' : status === 403 ? 'disabled' : 'Reanalyze',
      );
    }
    expect(screen.queryByText(token)).not.toBeInTheDocument();
  });

  it.each([
    { ...receipt, txHash: 'short' },
    { ...receipt, sourceHash: 'browser-fingerprint' },
    { ...receipt, explorerUrl: undefined },
  ])('rejects malformed Publish receipts', async (badReceipt) => {
    mockRequests(() => json(badReceipt));
    await expect(publishReport(analysis.backend!, caps, token)).rejects.toMatchObject({ malformed: true });
  });

  it.each([
    { endpoint: 'https://public.example', environment: 'local', enabled: true },
    { endpoint: base, environment: 'testnet', enabled: true },
    { endpoint: base, environment: 'unknown', enabled: true },
    { endpoint: base, environment: 'local', enabled: false },
  ])('does not offer Publish outside the controlled local policy', async ({ endpoint, environment, enabled }) => {
    const mock = mockRequests(() => json({ ...caps, registry: { ...caps.registry, environment, publishEnabled: enabled } }));
    render(<Actions endpoint={endpoint} report={{ ...analysis, backend: { ...analysis.backend!, apiBaseUrl: endpoint } }} />);
    await screen.findByText('Backend AI mode: Mock AI.');
    expect(screen.queryByRole('button', { name: 'Publish report' })).not.toBeInTheDocument();
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
  });
});

describe('read-only Verify and trust labels', () => {
  function enterHash(value = reportHash) {
    fireEvent.change(screen.getByLabelText('Canonical report hash'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify report hash' }));
  }

  it.each([
    [found, 200, 'Registry record found.'],
    [missing, 200, 'No registry record found for this hash.'],
    [{ error: 'offline' }, 502, 'Registry unavailable.'],
    [{ ...found, publishedAt: '42' }, 200, 'malformed response'],
    [{ ...found, reportHash: 'f'.repeat(64) }, 200, 'different report hash'],
  ])('distinguishes standalone lookup responses (%s, %i)', async (value, status, message) => {
    const mock = mockRequests((path) => path.startsWith('/api/registry/verify') ? json(value, status) : undefined);
    render(<RegistryLookup apiBaseUrl={base} />);
    enterHash();
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
    expect(requestTo(mock, '/api/registry/publish')).toHaveLength(0);
    if (value === found) {
      expect(screen.getByText(found.publisher)).toBeInTheDocument();
      expect(screen.getByText(String(found.publishedAt))).toBeInTheDocument();
      expect(screen.getByText(found.sourceHash)).toBeInTheDocument();
    }
  });

  it('rejects local fingerprints before making a lookup', async () => {
    const mock = mockRequests();
    await expect(verifyReport(base, 'deadbeef')).rejects.toMatchObject({ status: 400 });
    expect(mock).not.toHaveBeenCalled();
  });

  it('refuses a report-associated result with a mismatched source hash', async () => {
    mockRequests((path) => path.startsWith('/api/registry/verify')
      ? json({ ...found, sourceHash: 'e'.repeat(64) }) : undefined);
    render(<RegistryLookup apiBaseUrl={base} expected={{ status: 'submitted', registry: caps.registry, receipt }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Check submitted report' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('different source hash'));
    expect(screen.queryByText(/Registry record matches/)).not.toBeInTheDocument();
  });

  it('labels dashboard metrics and seeded analysis history as samples', () => {
    render(<><MetricsGrid /><AnalysisTable analyses={[MOCK_ANALYSES[0]]} onViewReport={() => {}} /></>);
    expect(screen.getByText(/Sample metrics · illustrative data/)).toBeInTheDocument();
    expect(screen.getByText(`${MOCK_ANALYSES[0].filename} (sample)`)).toBeInTheDocument();
  });
});
