import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  icon = 'search',
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-gutter-sm rounded-lg border border-dashed border-outline-variant bg-surface-container-low px-gutter-xl py-section text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-container-high text-primary">
        <Icon name={icon} className="text-headline-md" />
      </span>
      <h3 className="font-title text-title-lg text-on-surface">{title}</h3>
      <p className="max-w-md font-body text-body-md text-on-surface-variant">
        {description}
      </p>
      {action ? <div className="pt-gutter-sm">{action}</div> : null}
    </div>
  );
}
