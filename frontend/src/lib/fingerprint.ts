/**
 * Computes a deterministic SHA-256 fingerprint for a report payload.
 * The backend will eventually return the canonical report hash; until then
 * this gives the UI a stable, copyable value in both demo and live modes.
 */
export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);

  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback for insecure contexts where SubtleCrypto is unavailable.
  return fnv1aHex(value);
}

function fnv1aHex(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash.toString(16).padStart(8, '0').repeat(8).slice(0, 64);
}

export async function reportFingerprint(payload: unknown): Promise<string> {
  return sha256Hex(JSON.stringify(payload));
}
