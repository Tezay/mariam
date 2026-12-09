import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A bar of actions shown on a condition, at the end of the page's content: it sticks
 * above the phone's bottom bar, whose height the shell sets in `--dashboard-bottom-inset`.
 */
export function ActionBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('sticky bottom-[calc(var(--dashboard-bottom-inset)+1rem)] z-30', className)}>
      {children}
    </div>
  );
}
