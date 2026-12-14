import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

interface TextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> {
  label: string;
  labelAction?: ReactNode;
  hint?: ReactNode;
  error?: string;
  containerClassName?: string;
  textareaClassName?: string;
}

export function Textarea({
  label,
  labelAction,
  hint,
  error,
  containerClassName,
  textareaClassName,
  id,
  rows = 8,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = `${textareaId}-hint`;

  return (
    <div className={cn('flex flex-col gap-gutter-xs', containerClassName)}>
      <div className="flex items-center justify-between gap-gutter-md">
        <label
          htmlFor={textareaId}
          className="font-label text-label-md text-on-surface"
        >
          {label}
        </label>
        {labelAction}
      </div>
      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? hintId : undefined}
        className={cn(
          'w-full resize-y rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md font-mono text-mono-md text-on-surface transition-colors duration-state-change placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none',
          error && 'border-error focus:border-error focus:ring-error',
          textareaClassName,
        )}
        {...props}
      />
      {error ? (
        <span
          id={hintId}
          role="alert"
          className="font-body text-body-sm text-error"
        >
          {error}
        </span>
      ) : hint ? (
        <div
          id={hintId}
          className="font-body text-body-sm text-on-surface-variant"
        >
          {hint}
        </div>
      ) : null}
    </div>
  );
}
