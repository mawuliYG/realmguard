import { useEffect, useState } from 'react';

/**
 * Keeps a component mounted while its exit transition plays.
 * `mounted` should render the element; `state` drives open/closed classes.
 */
export function usePresence(open: boolean, exitMs = 150) {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }

    if (!mounted) {
      return;
    }

    const timeout = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(timeout);
  }, [open, exitMs, mounted]);

  return { mounted, state: open ? 'open' : 'closed' } as const;
}
