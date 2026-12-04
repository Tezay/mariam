import type { ComponentType, ReactNode } from 'react';

interface EmptyStateProps {
  /** A drawing where the page has nothing yet; `icon` for a rare case or a failure. */
  illustration?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({
  illustration,
  icon: Icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-10 text-center">
      {illustration ?? (Icon && <Icon className="mb-3 h-8 w-8 text-muted-foreground/60" />)}
      <h3
        className={
          illustration
            ? 'mt-3 text-base font-semibold text-foreground'
            : 'text-sm font-medium text-foreground'
        }
      >
        {title}
      </h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
