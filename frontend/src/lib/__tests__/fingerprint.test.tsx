/// <reference types="node" />
import { webcrypto } from 'node:crypto';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReportModal } from '@/components/analysis/ReportModal';
import { createDemoAnalysis } from '@/lib/analysis-engine';
import { reportFingerprint } from '@/lib/fingerprint';

describe('local report fingerprints', () => {
  it('computes SHA-256 using Web Crypto', async () => {
    vi.stubGlobal('crypto', webcrypto);

    await expect(reportFingerprint({})).resolves.toEqual({
      digest: '44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a',
      algorithm: 'SHA-256',
    });
  });

  it('identifies the fallback and labels it as local in the report', async () => {
    vi.stubGlobal('crypto', {});
    await expect(reportFingerprint({})).resolves.toEqual({
      digest: '5465b825',
      algorithm: 'FNV-1a 32-bit',
    });

    const analysis = await createDemoAnalysis({ filename: 'counter.gno', sourceCode: 'package main' });
    render(<ReportModal analysis={analysis} open onClose={() => {}} />);

    expect(screen.getByText('Local fingerprint (FNV-1a 32-bit)')).toBeInTheDocument();
    expect(screen.getByText(/canonical report hash.*non-cryptographic checksum/)).toBeInTheDocument();
    expect(screen.queryByText(/SHA-256/)).not.toBeInTheDocument();
  });
});
