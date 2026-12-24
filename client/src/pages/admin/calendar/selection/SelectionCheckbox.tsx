import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GroupState } from './useSelection';

interface SelectionCheckboxProps {
  /** 'some' shows as indeterminate. */
  state: GroupState;
  onToggle: () => void;
  size?: 'sm' | 'md';
  'aria-label'?: string;
}

export function SelectionCheckbox({
  state,
  onToggle,
  size = 'md',
  ...aria
}: SelectionCheckboxProps) {
  const active = state !== 'none';
  const box = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const icon = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === 'some' ? 'mixed' : state === 'all'}
      aria-label={aria['aria-label']}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-[5px] border-2 transition-colors',
        box,
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-muted-foreground/40 bg-transparent hover:border-primary/60'
      )}
    >
      {state === 'all' && <Check className={icon} strokeWidth={3} />}
      {state === 'some' && <Minus className={icon} strokeWidth={3} />}
    </button>
  );
}
