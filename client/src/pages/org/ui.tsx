import type { ComponentType, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface IconProps {
  className?: string;
}
type Icon = ComponentType<IconProps>;

export function StatTile({
  label,
  value,
  icon: IconComp,
}: {
  label: string;
  value: ReactNode;
  icon?: Icon;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {IconComp && <IconComp className="h-4 w-4 text-muted-foreground" />}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
        {value}
      </div>
    </div>
  );
}

export function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        active
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
          : 'bg-muted text-muted-foreground'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          active ? 'bg-emerald-500' : 'bg-muted-foreground/50'
        )}
      />
      {active ? 'Actif' : 'Inactif'}
    </span>
  );
}
