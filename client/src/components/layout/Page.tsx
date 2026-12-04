import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageProps {
  /** What the page is for, in one sentence. */
  description?: ReactNode;
  action?: ReactNode;
  /** `reading` keeps a form to a line length the eye can follow. */
  width?: 'full' | 'reading';
  children: ReactNode;
}

export function Page({ description, action, width = 'full', children }: PageProps) {
  return (
    <div className={cn('container-mariam space-y-6 py-6', width === 'reading' && 'max-w-reading')}>
      {(description || action) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
          {action && <div className="flex shrink-0 flex-wrap gap-2 sm:ml-auto">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
