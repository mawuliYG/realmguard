import { useState, type FormEvent } from 'react';
import { ApiError, fetchCapabilities, isCanonicalHash, verifyReport } from '@/lib/api-client';
import type { BackendCapabilities, Publication, VerifyResponse } from '@/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function registryContext(registry: BackendCapabilities['registry']): string {
  const environment = {
    local: 'Local gnodev',
    testnet: 'Testnet',
    mainnet: 'Mainnet',
    unknown: 'Unknown environment',
  }[registry.environment];
  return `${environment} · ${registry.realmPath || 'Realm not declared'} (operator-declared)`;
}

type LookupResult = { record: VerifyResponse; registry: BackendCapabilities['registry'] };

export function RegistryLookup({ apiBaseUrl, expected }: {
  apiBaseUrl: string;
  expected?: Extract<Publication, { status: 'submitted' }>;
}) {
  const [hash, setHash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LookupResult>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !apiBaseUrl.trim()) return;
    setResult(undefined);
    setError('');
    const reportHash = expected?.receipt.reportHash ?? hash.trim();
    if (!isCanonicalHash(reportHash)) {
      setError('Enter a 64-character hexadecimal canonical report hash.');
      return;
    }

    setBusy(true);
    try {
      const { registry } = await fetchCapabilities(apiBaseUrl);
      if (!registry.enabled || !registry.realmPath) {
        setError('Registry unavailable or not configured on this backend.');
        return;
      }
      if (expected && (expected.registry.environment !== registry.environment ||
                       expected.registry.realmPath !== registry.realmPath)) {
        setError('The configured registry differs from the submission. Check the original registry.');
        return;
      }

      const record = await verifyReport(apiBaseUrl, reportHash);
      if (record.found && expected && record.sourceHash !== expected.receipt.sourceHash) {
        setError('The registry returned a different source hash. The record does not match this submission.');
        return;
      }
      setResult({ record, registry });
    } catch (error) {
      if (error instanceof ApiError && error.malformed) {
        setError('The backend returned a malformed response. No registry record was confirmed.');
      } else if (error instanceof ApiError && error.message === 'The registry returned a different report hash.') {
        setError(error.message);
      } else if (error instanceof ApiError && error.status === 400) {
        setError('The registry rejected the report hash.');
      } else {
        setError('Registry unavailable. Check the API settings and try the lookup again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => { void submit(event); }} className="flex flex-col gap-gutter-sm">
      {expected ? null : (
        <Input label="Canonical report hash" value={hash} disabled={busy}
          onChange={(event) => { setHash(event.target.value); setResult(undefined); setError(''); }} />
      )}
      <Button type="submit" variant="secondary" disabled={busy || !apiBaseUrl.trim()}>
        {busy ? 'Checking registry…' : expected ? 'Check submitted report' : 'Verify report hash'}
      </Button>
      {!apiBaseUrl.trim() && <p>Configure a backend API URL in Settings to check the registry.</p>}
      {error && <p role="alert" className="text-error">{error}</p>}
      {result && (
        <div role="status" className="flex flex-col gap-gutter-xs break-words">
          <p>{registryContext(result.registry)}</p>
          <p>{result.record.found
            ? expected ? 'Registry record matches the submitted hashes.' : 'Registry record found.'
            : 'No registry record found for this hash.'}</p>
          {result.record.found && (
            <>
              <dl className="grid gap-gutter-xs text-body-sm">
                <div><dt>Canonical report hash</dt><dd className="break-all font-mono">{result.record.reportHash}</dd></div>
                <div><dt>Source hash</dt><dd className="break-all font-mono">{result.record.sourceHash}</dd></div>
                <div><dt>Publisher</dt><dd>{result.record.publisher}</dd></div>
                <div><dt>Risk</dt><dd>{result.record.riskClassification}</dd></div>
                <div><dt>Analyzer version</dt><dd>{result.record.analyzerVersion}</dd></div>
                <div><dt>Block height</dt><dd>{result.record.publishedAt}</dd></div>
              </dl>
              <p>A registry record does not certify contract security or confirm an associated transaction.</p>
            </>
          )}
        </div>
      )}
    </form>
  );
}
