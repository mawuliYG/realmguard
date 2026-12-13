import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { usePresence } from '@/hooks/usePresence';
import { IconButton } from '@/components/ui/IconButton';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}

const sizeClasses = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
} as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'lg',
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const { mounted } = usePresence(open, 150);

  useBodyScrollLock(open);
  useFocusTrap(open, panelRef, { onEscape: onClose });

  if (!mounted) {
    return null;
  }

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[70] flex items-center justify-center p-gutter-lg sm:p-gutter-xl',
        !open && 'pointer-events-none',
      )}
    >
      <div
        className={cn(
          'absolute inset-0 bg-scrim/75',
          open ? 'animate-overlay-in' : 'animate-overlay-out',
        )}
        aria-hidden="true"
        onClick={open ? onClose : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low',
          sizeClasses[size],
          open ? 'animate-panel-in' : 'animate-panel-out',
        )}
      >
        <header className="flex items-start justify-between gap-gutter-md border-b border-outline-variant p-gutter-xl">
          <div className="flex min-w-0 flex-col gap-gutter-xs">
            <h2
              id={titleId}
              className="font-title text-title-lg text-on-surface"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="font-body text-body-sm text-on-surface-variant"
              >
                {description}
              </p>
            ) : null}
          </div>
          <IconButton
            icon="close"
            label="Close dialog"
            variant="ghost"
            onClick={onClose}
            className="-mr-gutter-sm -mt-gutter-xs"
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-gutter-xl">{children}</div>
        {footer ? (
          <footer className="border-t border-outline-variant p-gutter-xl">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
