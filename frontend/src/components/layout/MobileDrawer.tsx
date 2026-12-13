import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { usePresence } from '@/hooks/usePresence';
import { IconButton } from '@/components/ui/IconButton';
import { SidebarContent } from '@/components/layout/Sidebar';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 150);

  useBodyScrollLock(open);
  useFocusTrap(open, panelRef, { onEscape: onClose });

  if (!mounted) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-[65] lg:hidden">
      <div
        className={cn(
          'absolute inset-0 bg-scrim/70',
          open ? 'animate-overlay-in' : 'animate-overlay-out',
        )}
        aria-hidden="true"
        onClick={open ? onClose : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        tabIndex={-1}
        data-state={state}
        className={cn(
          'absolute top-0 left-0 flex h-dvh w-[280px] max-w-[85vw] flex-col overflow-y-auto border-r border-outline-variant bg-surface-container-low',
          open ? 'animate-drawer-in' : 'animate-drawer-out',
          !open && 'pointer-events-none',
        )}
      >
        <SidebarContent
          onNavigate={onClose}
          brandAction={
            <IconButton
              icon="close"
              label="Close navigation menu"
              variant="ghost"
              onClick={onClose}
            />
          }
        />
      </div>
    </div>,
    document.body,
  );
}
