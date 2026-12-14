import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/layout/Sidebar';
import { IconButton } from '@/components/ui/IconButton';

interface MobileHeaderProps {
  onOpenMenu: () => void;
}

export function MobileHeader({ onOpenMenu }: MobileHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-lg lg:hidden">
      <Link
        to="/overview"
        className="flex items-center gap-gutter-sm rounded-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        aria-label="RealmGuard AI — overview"
      >
        <BrandMark size="sm" />
        <span className="font-title text-title-md text-on-surface">
          RealmGuard AI
        </span>
      </Link>
      <IconButton
        icon="menu"
        label="Open navigation menu"
        variant="ghost"
        iconClassName="text-headline-md"
        onClick={onOpenMenu}
      />
    </header>
  );
}
