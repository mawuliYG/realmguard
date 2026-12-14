import { useEffect } from 'react';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `RealmGuard AI — ${title}`;
  }, [title]);
}
