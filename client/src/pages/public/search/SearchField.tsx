import { LocateFixed, Search } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import type { SearchState } from './use-search-state';

export function SearchField({ state, large = false }: { state: SearchState; large?: boolean }) {
  const { draft, setDraft, position, org } = state;
  const height = large ? 'h-14 lg:h-16' : 'h-12';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher un restaurant</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-site-subtle"
          />
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={100}
            placeholder={org ? 'Restaurant ou ville' : 'Restaurant, ville ou organisation'}
            className={cn(
              'w-full rounded-2xl border border-site-line bg-site-surface pl-12 pr-4 text-site-text placeholder:text-site-subtle focus:border-site-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand',
              height,
              large ? 'text-base shadow-lg lg:text-lg' : 'text-base'
            )}
          />
        </label>
        <button
          type="button"
          aria-pressed={position.status === 'located'}
          onClick={position.position ? position.forget : position.locate}
          className={cn(
            'flex shrink-0 items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand',
            height,
            large && 'shadow-lg',
            position.position
              ? 'border-site-brand-solid bg-site-brand-solid text-white'
              : 'border-site-line bg-site-surface text-site-brand hover:border-site-brand'
          )}
        >
          {position.status === 'locating' ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <LocateFixed aria-hidden className="h-4 w-4" />
          )}
          <span className="max-sm:sr-only">Autour de moi</span>
        </button>
      </div>
      {position.status === 'unavailable' && (
        <p
          role="status"
          className="rounded-xl bg-site-danger-soft px-3 py-2 text-[13px] font-semibold text-site-danger"
        >
          Position indisponible&nbsp;: autorisez-la dans votre navigateur, ou cherchez une ville.
        </p>
      )}
    </div>
  );
}
