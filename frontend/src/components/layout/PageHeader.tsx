import type { ReactNode } from 'react';
import { useApp } from '@/app/AppProvider';
import { NETWORK_LABELS } from '@/data/mock-data';

interface PageHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  const { network } = useApp();
  const networkLabel = NETWORK_LABELS[network];

  return (
    <header className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-on-surface">
          {title}
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          {description}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-gutter-sm self-start sm:self-auto">
        {action}
        <div
          className="flex items-center gap-gutter-sm rounded-full border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-xs"
          aria-label={`Connected to ${networkLabel}`}
        >
          <span
            className="inline-block h-2 w-2 rounded-full bg-success"
            aria-hidden="true"
          />
          <span className="font-label text-label-md whitespace-nowrap text-on-surface">
            {networkLabel}
          </span>
        </div>
      </div>
    </header>
  );
}
