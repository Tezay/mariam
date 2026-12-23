import { cn } from '@/lib/utils';
import { RELIABILITY, type Reliability } from './reading';

export function ReliabilityBadge({
  value,
  className,
}: {
  value: Reliability | null | undefined;
  className?: string;
}) {
  if (!value) return null;
  const { label, hint, tone } = RELIABILITY[value];
  return (
    <span
      title={hint}
      className={cn(
        'inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium',
        tone,
        className
      )}
    >
      {label}
    </span>
  );
}
