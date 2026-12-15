import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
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
      {action && <div className="self-start sm:self-auto">{action}</div>}
    </header>
  );
}
