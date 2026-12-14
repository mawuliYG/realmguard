import type { FingerprintAlgorithm } from '@/types';

/** Fingerprints a browser report payload for local display. */
export async function reportFingerprint(payload: unknown): Promise<{
  digest: string;
  algorithm: FingerprintAlgorithm;
}> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));

  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return {
      digest: Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join(''),
      algorithm: 'SHA-256',
    };
  }

  // A non-cryptographic fallback for browsers without Web Crypto.
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }

  return {
    digest: hash.toString(16).padStart(8, '0'),
    algorithm: 'FNV-1a 32-bit',
  };
}
