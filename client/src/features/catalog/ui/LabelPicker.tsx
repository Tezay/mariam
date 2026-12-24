import type { ReactNode } from 'react';
import { TagIcon } from '@/components/TagIcon';
import type { CertificationItem, DietaryTag } from '@/lib/api/taxonomy';
import { cn } from '@/lib/utils';
import { CertificationLogo } from './TaxonomyBadges';

interface PickerProps<T> {
  items: T[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

function Chips<T extends { id: string }>({
  items,
  selected,
  onChange,
  children,
}: PickerProps<T> & { children: (item: T) => ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const active = selected.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() =>
              onChange(active ? selected.filter((id) => id !== item.id) : [...selected, item.id])
            }
            aria-pressed={active}
            className={cn(
              'flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors',
              active
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-muted text-muted-foreground hover:border-primary/40'
            )}
          >
            {children(item)}
          </button>
        );
      })}
    </div>
  );
}

export function TagPicker(props: PickerProps<DietaryTag>) {
  return (
    <Chips {...props}>
      {(tag) => (
        <>
          {tag.icon && <TagIcon name={tag.icon} className="h-3.5 w-3.5 shrink-0" />}
          {tag.label}
        </>
      )}
    </Chips>
  );
}

export function CertificationPicker(props: PickerProps<CertificationItem>) {
  return (
    <Chips {...props}>
      {(certification) => (
        <>
          <CertificationLogo certification={certification} className="h-3.5 w-3.5" />
          {certification.name}
        </>
      )}
    </Chips>
  );
}
