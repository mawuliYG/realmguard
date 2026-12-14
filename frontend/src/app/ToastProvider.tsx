import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import type { IconName } from '@/types/icons';

type ToastTone = 'info' | 'success' | 'error';

interface ToastOptions {
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toneStyles: Record<ToastTone, { icon: IconName; iconClass: string }> = {
  info: { icon: 'info', iconClass: 'text-tertiary' },
  success: { icon: 'check_circle', iconClass: 'text-success' },
  error: { icon: 'error', iconClass: 'text-error' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((previous) => previous.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const item: ToastItem = {
      id,
      message,
      tone: options.tone ?? 'info',
      durationMs: options.durationMs ?? 4000,
    };

    setToasts((previous) => [...previous.slice(-2), item]);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[80] flex flex-col items-end gap-gutter-sm sm:inset-x-auto sm:right-6 sm:bottom-6"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const styles = toneStyles[item.tone];

  useEffect(() => {
    const timeout = setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => clearTimeout(timeout);
  }, [item.id, item.durationMs, onDismiss]);

  return (
    <div
      className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-high p-gutter-md text-on-surface"
      role="status"
    >
      <span
        className={cn(
          'material-symbols-outlined mt-px text-title-lg',
          styles.iconClass,
        )}
        aria-hidden="true"
      >
        {styles.icon}
      </span>
      <p className="min-w-0 flex-1 font-body text-body-md text-on-surface">
        {item.message}
      </p>
      <button
        type="button"
        className="rounded-sm p-0.5 text-on-surface-variant transition-colors duration-state-change hover:text-on-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used inside <ToastProvider>.');
  }

  return context;
}
