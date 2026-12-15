import { useApp } from '@/app/AppProvider';
import { RegistryLookup } from '@/components/analysis/RegistryLookup';

export function TrustPanel() {
  const { settings: { apiBaseUrl } } = useApp();
  return (
    <section
      aria-labelledby="trust-heading"
      className="flex flex-col gap-gutter-lg rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl"
    >
      <h2 id="trust-heading" className="font-title text-title-lg text-on-surface">Registry lookup</h2>
      <p className="text-body-sm text-outline">Use a canonical hash returned by the backend Publish API.</p>
      <RegistryLookup key={apiBaseUrl} apiBaseUrl={apiBaseUrl} />
    </section>
  );
}
