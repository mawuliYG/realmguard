import { cn } from '@/lib/cn';
import type { IconName } from '@/types/icons';

interface IconProps {
  name: IconName;
  className?: string;
  filled?: boolean;
  label?: string;
}

/**
 * Material Symbols ligature icon. Decorative by default; pass `label` when the
 * icon carries meaning on its own.
 */
export function Icon({ name, className, filled = false, label }: IconProps) {
  return (
    <span
      className={cn(
        'material-symbols-outlined shrink-0',
        filled && 'icon-filled',
        className,
      )}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      {name}
    </span>
  );
}

export type { IconName };
