import type { ComponentType, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { TONE_CLASS, type KpiDelta } from './delta';

interface KpiCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: KpiDelta | null;
  icon?: ComponentType<{ className?: string }>;
  loading?: boolean;
}

export function KpiCard({ label, value, hint, delta, icon: Icon, loading }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </span>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />}
      </div>

      {loading ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : (
        <div className="mt-2 text-[1.625rem] font-bold tabular-nums leading-tight tracking-tight text-foreground">
          {value}
        </div>
      )}

      {!loading && (delta || hint) && (
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
          {delta && <span className={cn('font-medium', TONE_CLASS[delta.tone])}>{delta.text}</span>}
          {hint && <span className="text-muted-foreground">{hint}</span>}
        </div>
      )}
    </div>
  );
}
