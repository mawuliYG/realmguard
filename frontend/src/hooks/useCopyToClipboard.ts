import { useCallback, useEffect, useRef, useState } from 'react';
import { copyText } from '@/lib/clipboard';

export type CopyStatus = 'idle' | 'copied' | 'error';

export function useCopyToClipboard(resetMs = 2000) {
  const [status, setStatus] = useState<CopyStatus>('idle');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const copy = useCallback(
    async (value: string): Promise<boolean> => {
      const success = await copyText(value);
      clearTimer();
      setStatus(success ? 'copied' : 'error');
      timeoutRef.current = setTimeout(() => setStatus('idle'), resetMs);
      return success;
    },
    [clearTimer, resetMs],
  );

  useEffect(() => clearTimer, [clearTimer]);

  return {
    status,
    copied: status === 'copied',
    copyFailed: status === 'error',
    copy,
    reset: () => {
      clearTimer();
      setStatus('idle');
    },
  };
}
