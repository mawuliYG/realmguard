import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'link';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  isLoading?: boolean;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary-container text-on-primary-container hover:bg-inverse-primary focus-visible:ring-primary',
  secondary:
    'border border-outline-variant bg-surface-container-high text-on-surface hover:bg-surface-bright focus-visible:ring-primary',
  outline:
    'border border-outline bg-transparent text-on-surface hover:border-primary hover:text-primary focus-visible:ring-primary',
  ghost:
    'bg-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface focus-visible:ring-primary',
  danger:
    'border border-error/40 bg-error-container/30 text-on-error-container hover:bg-error-container/50 focus-visible:ring-error',
  link: 'bg-transparent p-0 text-primary hover:underline underline-offset-2 focus-visible:ring-primary',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-gutter-md py-gutter-xs text-label-md',
  md: 'px-gutter-lg py-gutter-sm text-label-lg',
  lg: 'px-gutter-xl py-gutter-md text-label-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leadingIcon,
  trailingIcon,
  isLoading = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-gutter-sm rounded-[8px] font-label transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-offset-0 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        variant !== 'link' && sizeClasses[size],
        variantClasses[variant],
        fullWidth && 'w-full',
        className,
      )}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <Icon
          name="progress_activity"
          className="animate-spin text-title-md"
        />
      ) : leadingIcon ? (
        <Icon name={leadingIcon} className="text-title-md" />
      ) : null}
      {children}
      {!isLoading && trailingIcon ? (
        <Icon name={trailingIcon} className="text-title-md" />
      ) : null}
    </button>
  );
}
