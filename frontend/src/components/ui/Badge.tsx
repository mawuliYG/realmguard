import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { BadgeTone } from '@/lib/format';

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  withDot?: boolean;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  critical: 'bg-error-container text-on-error-container',
  high: 'bg-warning-container text-on-warning-container',
  medium: 'bg-tertiary-container text-on-tertiary-container',
  low: 'bg-success-container text-on-success-container',
  info: 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
  success: 'bg-success-container text-on-success-container',
  primary: 'bg-primary-container text-on-primary-container',
  neutral: 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
};

export function Badge({
  tone = 'neutral',
  children,
  withDot = false,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-gutter-xs whitespace-nowrap rounded-full px-gutter-sm py-gutter-xs font-label text-label-sm',
        toneClasses[tone],
        className,
      )}
    >
      {withDot ? (
        <span
          className="inline-block h-1.5 w-1.5 rounded-full bg-current"
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
