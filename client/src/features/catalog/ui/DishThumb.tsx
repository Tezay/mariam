import { Utensils } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DishThumb({
  url,
  name,
  className,
}: {
  url: string | null;
  name?: string;
  className?: string;
}) {
  if (url) {
    return <img src={url} alt="" className={cn('shrink-0 rounded-lg object-cover', className)} />;
  }
  const initial = name?.trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg bg-primary/10 font-semibold text-primary',
        className
      )}
    >
      {initial || <Utensils className="h-1/2 w-1/2" />}
    </span>
  );
}
