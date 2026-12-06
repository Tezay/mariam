import { Star } from 'lucide-react';
import { useFavorites } from '@/lib/favorites';
import { cn } from '@/lib/utils';

export function FavoriteButton({
  siteKey,
  name,
  className,
}: {
  siteKey: string;
  name: string;
  className?: string;
}) {
  const { favorites, toggle } = useFavorites();
  const on = favorites.includes(siteKey);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Retirer ${name} de mes restaurants` : `Ajouter ${name} à mes restaurants`}
      title={on ? 'Retirer de mes restaurants' : 'Ajouter à mes restaurants'}
      onClick={() => toggle(siteKey)}
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-site-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand',
        on ? 'text-site-soon' : 'text-site-subtle',
        className
      )}
    >
      <Star aria-hidden className={cn('h-5 w-5', on && 'fill-current')} />
    </button>
  );
}
