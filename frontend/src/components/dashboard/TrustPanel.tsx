import { useApp } from '@/app/AppProvider';
import { NETWORK_LABELS, TRUST_VERIFICATION } from '@/data/mock-data';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { truncateMiddle } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';

export function TrustPanel() {
  const { network } = useApp();
  const { status, copy } = useCopyToClipboard();
  const copied = status === 'copied';
  const copyFailed = status === 'error';

  const feedback = copied
    ? 'Fingerprint copied to clipboard.'
    : copyFailed
      ? 'Unable to copy. Select the fingerprint manually.'
      : TRUST_VERIFICATION.fingerprintHint;

  return (
    <section
      aria-labelledby="trust-heading"
      className="flex flex-col gap-gutter-lg rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <h2
          id="trust-heading"
          className="font-title text-title-lg text-on-surface"
        >
          Trust &amp; Verification
        </h2>
        <Icon name="verified" className="text-title-lg text-primary" />
      </header>

      <div className="flex flex-col gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container p-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Gno.land network status
          </span>
          <Badge tone="success" withDot>
            {TRUST_VERIFICATION.status}
          </Badge>
        </div>
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-outline">Block height</span>
          <span className="font-mono text-mono-sm text-on-surface tabular-nums">
            #{TRUST_VERIFICATION.blockHeight}
          </span>
        </div>
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-outline">RPC latency</span>
          <span className="font-mono text-mono-sm text-on-surface tabular-nums">
            {TRUST_VERIFICATION.latency}
          </span>
        </div>
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-outline">Network</span>
          <span className="font-mono text-mono-sm text-on-surface">
            {NETWORK_LABELS[network]}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container p-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            On-chain verification
          </span>
          <Badge tone="primary">{TRUST_VERIFICATION.attestation}</Badge>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          Latest audit proof anchored to{' '}
          <span className="font-mono text-mono-sm break-all text-on-surface">
            {TRUST_VERIFICATION.realmPath}
          </span>
          .
        </p>
        <div className="flex items-center justify-between gap-gutter-sm border-t border-outline-variant pt-gutter-xs">
          <span className="font-body text-body-sm text-outline">Tx hash</span>
          <span className="font-mono text-mono-sm text-primary tabular-nums">
            {TRUST_VERIFICATION.txHash}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface-variant">
          Report fingerprint (SHA-256)
        </span>
        <div className="flex items-center justify-between gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest px-gutter-md py-gutter-sm">
          <code
            id="fingerprint-value"
            className="truncate font-mono text-mono-sm text-on-surface"
            title={TRUST_VERIFICATION.fingerprint}
          >
            {truncateMiddle(TRUST_VERIFICATION.fingerprint)}
          </code>
          <IconButton
            icon={copied ? 'check' : copyFailed ? 'error' : 'content_copy'}
            label="Copy report fingerprint"
            onClick={() => {
              void copy(TRUST_VERIFICATION.fingerprint);
            }}
          />
        </div>
        <span
          id="copy-feedback"
          aria-live="polite"
          className={
            copyFailed
              ? 'font-body text-body-sm text-error'
              : 'font-body text-body-sm text-outline'
          }
        >
          {feedback}
        </span>
      </div>
    </section>
  );
}
