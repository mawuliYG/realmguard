import { NavLink } from 'react-router-dom';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { NAVIGATION } from '@/constants/analysis';
import { ENGINE_INFO } from '@/data/mock-data';
import { Icon } from '@/components/ui/Icon';

interface BrandMarkProps {
  size?: 'sm' | 'md';
}

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container',
        size === 'md' ? 'h-9 w-9' : 'h-8 w-8',
      )}
      aria-hidden="true"
    >
      <Icon
        name="shield_lock"
        className={size === 'md' ? 'text-title-lg' : 'text-title-md'}
      />
    </span>
  );
}

interface SidebarContentProps {
  onNavigate?: () => void;
  brandAction?: ReactNode;
  className?: string;
}

export function SidebarContent({
  onNavigate,
  brandAction,
  className,
}: SidebarContentProps) {
  return (
    <div className={cn('flex h-full flex-col justify-between', className)}>
      <div className="flex flex-col gap-gutter-xl p-gutter-xl">
        <div className="flex items-center justify-between gap-gutter-sm">
          <NavLink
            to="/overview"
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-gutter-md rounded-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            aria-label="RealmGuard AI — overview"
          >
            <BrandMark />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-title text-title-md text-on-surface">
                RealmGuard AI
              </span>
              <span className="truncate font-label text-label-sm text-outline">
                Gno.land Security
              </span>
            </span>
          </NavLink>
          {brandAction}
        </div>

        <nav aria-label="Primary navigation" className="flex flex-col gap-gutter-xs">
          {NAVIGATION.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-gutter-md rounded-[8px] px-gutter-md py-gutter-sm font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                )
              }
            >
              <Icon name={item.icon} className="text-title-md" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-gutter-xs border-t border-outline-variant p-gutter-xl">
        <span className="font-label text-label-sm text-outline">
          Engine v{ENGINE_INFO.version}
        </span>
        <span className="font-body text-body-sm text-on-surface-variant">
          {ENGINE_INFO.description}
        </span>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 border-r border-outline-variant bg-surface-container-low lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
      <SidebarContent />
    </aside>
  );
}
