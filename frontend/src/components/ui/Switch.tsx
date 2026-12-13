import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  className,
}: SwitchProps) {
  const labelId = useId();
  const descriptionId = useId();

  return (
    <div className={cn('flex items-start justify-between gap-gutter-lg', className)}>
      <div className="flex flex-col gap-gutter-xs">
        <span
          id={labelId}
          className="font-label text-label-lg text-on-surface"
        >
          {label}
        </span>
        {description ? (
          <span
            id={descriptionId}
            className="font-body text-body-sm text-on-surface-variant"
          >
            {description}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        aria-disabled={disabled || undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-low focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-primary-container bg-primary-container'
            : 'border-outline-variant bg-surface-container-highest',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full transition-transform duration-state-change ease-state-change',
            checked
              ? 'translate-x-[22px] bg-on-primary-container'
              : 'translate-x-1 bg-on-surface-variant',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
