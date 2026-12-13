import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label: string;
  labelAction?: ReactNode;
  hint?: ReactNode;
  error?: string;
  leadingIcon?: IconName;
  mono?: boolean;
  containerClassName?: string;
  inputClassName?: string;
}

export function Input({
  label,
  labelAction,
  hint,
  error,
  leadingIcon,
  mono = true,
  containerClassName,
  inputClassName,
  id,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;

  return (
    <div className={cn('flex w-full flex-col gap-gutter-xs', containerClassName)}>
      <div className="flex items-center justify-between gap-gutter-sm">
        <label
          htmlFor={inputId}
          className="font-label text-label-md text-on-surface"
        >
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative flex items-center">
        {leadingIcon ? (
          <Icon
            name={leadingIcon}
            className="pointer-events-none absolute left-3 text-title-md text-outline"
          />
        ) : null}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? hintId : undefined}
          className={cn(
            'w-full rounded-[8px] border border-outline-variant bg-surface-container-lowest py-gutter-sm pr-gutter-md text-on-surface transition-colors duration-state-change placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60',
            mono ? 'font-mono text-mono-md' : 'font-body text-body-md',
            leadingIcon ? 'pl-10' : 'pl-gutter-md',
            error && 'border-error focus:border-error focus:ring-error',
            inputClassName,
          )}
          {...props}
        />
      </div>
      {error ? (
        <span
          id={hintId}
          role="alert"
          className="font-body text-body-sm text-error"
        >
          {error}
        </span>
      ) : hint ? (
        <span
          id={hintId}
          className="font-body text-body-sm text-on-surface-variant"
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}
