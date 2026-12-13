import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  variant?: 'surface' | 'ghost' | 'primary';
  size?: 'sm' | 'md';
  iconClassName?: string;
}

const variantClasses = {
  surface:
    'border border-outline-variant bg-surface-container-high text-on-surface-variant hover:bg-surface-bright hover:text-on-surface',
  ghost:
    'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
  primary:
    'bg-primary-container text-on-primary-container hover:bg-inverse-primary',
} as const;

export function IconButton({
  icon,
  label,
  variant = 'surface',
  size = 'sm',
  iconClassName = 'text-title-md',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[8px] transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
        size === 'sm' ? 'p-gutter-xs' : 'p-gutter-sm',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      <Icon name={icon} className={iconClassName} />
    </button>
  );
}
