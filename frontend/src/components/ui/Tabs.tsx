import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/types/icons';

export interface TabItem {
  id: string;
  label: ReactNode;
  icon?: IconName;
}

interface TabsProps {
  items: readonly TabItem[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  idPrefix: string;
  variant?: 'segmented' | 'underline';
  className?: string;
}

export function Tabs({
  items,
  value,
  onChange,
  ariaLabel,
  idPrefix,
  variant = 'segmented',
  className,
}: TabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const moveFocus = (index: number) => {
    const bounded = (index + items.length) % items.length;
    onChange(items[bounded].id);
    tabRefs.current[bounded]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        moveFocus(index + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        moveFocus(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        moveFocus(0);
        break;
      case 'End':
        event.preventDefault();
        moveFocus(items.length - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        variant === 'segmented'
          ? 'inline-flex self-start rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-xs'
          : 'flex gap-gutter-xl overflow-x-auto border-b border-outline-variant',
        className,
      )}
    >
      {items.map((item, index) => {
        const selected = item.id === value;

        return (
          <button
            key={item.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'inline-flex items-center gap-gutter-sm whitespace-nowrap font-label transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
              variant === 'segmented'
                ? 'rounded-sm px-gutter-md py-gutter-xs text-label-md'
                : '-mb-px border-b-2 px-0 pt-gutter-sm pb-gutter-md text-label-lg',
              selected
                ? variant === 'segmented'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border-primary text-on-surface'
                : cn(
                    'text-on-surface-variant hover:text-on-surface',
                    variant === 'segmented'
                      ? 'hover:bg-transparent'
                      : 'border-transparent',
                  ),
            )}
          >
            {item.icon ? <Icon name={item.icon} className="text-title-md" /> : null}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
