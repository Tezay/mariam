import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { List, Map as MapIcon, Search, X } from 'lucide-react';
import { SearchIllustration, ServiceIllustration } from '@/components/illustrations';
import { Spinner } from '@/components/ui/spinner';
import type { SiteResult } from '@/lib/api/sites';
import type { MapTiles } from '@/lib/runtime-config';
import { cn } from '@/lib/utils';
import { SortSelect } from './FilterBar';
import { siteKey } from './result-view';
import { facetsChosen, pageParams } from './search-params';
import { SiteResultCard } from './SiteResultCard';
import { SitesMap } from './SitesMap';
import type { SearchState } from './use-search-state';

const BUTTON =
  'flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand';

const hrefOf = (site: SiteResult) => `/${siteKey(site)}`;
const cardId = (key: string) => `site-${key.replace('/', '--')}`;

function Message({
  illustration,
  title,
  children,
}: {
  illustration: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[20px] border border-site-line bg-site-surface px-6 py-10 text-center">
      {illustration}
      <p className="max-w-md text-lg font-bold">{title}</p>
      {children}
    </div>
  );
}

interface SearchResultsProps {
  state: SearchState;
  tiles: MapTiles | null;
  /** On an organization's page, when other organizations could answer. */
  everywhere: boolean;
  /** Dishes answered the search: no need to say that no restaurant did. */
  quietWhenEmpty?: boolean;
}

export function SearchResults({
  state,
  tiles,
  everywhere,
  quietWhenEmpty = false,
}: SearchResultsProps) {
  const { search, filters, view, setView } = state;
  const [selected, setSelected] = useState<string | null>(null);

  const select = useCallback((key: string) => {
    setSelected(key);
    const card = document.getElementById(cardId(key));
    // Hidden behind the phone's map view: the map shows the card itself.
    if (!card || card.offsetParent === null) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  }, []);

  const chosen = search.sites.find((site) => siteKey(site) === selected);
  const found = !search.loading && search.total > 0;
  let list: ReactNode;
  if (search.loading) {
    list = (
      <div className="flex justify-center py-12">
        <Spinner className="h-6 w-6 text-site-brand" />
      </div>
    );
  } else if (search.failed && search.sites.length === 0) {
    list = (
      <Message
        illustration={<ServiceIllustration className="w-36" />}
        title="La recherche est indisponible pour le moment. Réessayez dans un instant."
      />
    );
  } else if (search.total === 0 && quietWhenEmpty) {
    list = null;
  } else if (search.total === 0) {
    const facets = facetsChosen(filters);
    list = (
      <Message
        illustration={<SearchIllustration className="w-36" />}
        title={
          !filters.q
            ? 'Aucun restaurant ne correspond à ces filtres'
            : facets
              ? `Aucun restaurant ne correspond à «\u00a0${filters.q}\u00a0» avec ces filtres`
              : `Aucun restaurant ni plat ne correspond à «\u00a0${filters.q}\u00a0»`
        }
      >
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={state.clear}
            className={cn(
              BUTTON,
              'border border-site-line bg-site-surface hover:border-site-brand'
            )}
          >
            <X aria-hidden className="h-4 w-4" />
            {!filters.q ? 'Effacer les filtres' : facets ? 'Tout effacer' : 'Effacer la recherche'}
          </button>
          {everywhere && (
            <Link
              to={`/?${pageParams(filters)}`}
              className={cn(BUTTON, 'bg-site-brand-solid text-white')}
            >
              <Search aria-hidden className="h-4 w-4" />
              Chercher partout
            </Link>
          )}
        </div>
      </Message>
    );
  } else {
    list = (
      <div className={cn('flex flex-col gap-3', search.updating && 'opacity-60')}>
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="text-sm font-semibold text-site-subtle">
            {search.total}&nbsp;{search.total === 1 ? 'restaurant' : 'restaurants'}
          </p>
          <div className="flex items-center gap-2">
            <SortSelect
              value={filters.sort}
              onChange={(sort) => state.update({ ...filters, sort })}
              defaultSort={state.defaultSort}
              sorts={state.sorts}
            />
            {tiles && (
              <div className="flex rounded-xl bg-site-raised p-1 lg:hidden">
                {(
                  [
                    ['list', 'Liste', List],
                    ['map', 'Carte', MapIcon],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={view === id}
                    onClick={() => setView(id)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] font-semibold',
                      view === id ? 'bg-site-surface shadow-sm' : 'text-site-subtle'
                    )}
                  >
                    <Icon aria-hidden className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={cn('flex flex-col gap-3', tiles && view === 'map' && 'max-lg:hidden')}>
          <ul aria-label="Restaurants" className="flex flex-col gap-3">
            {search.sites.map((site) => {
              const key = siteKey(site);
              return (
                <li
                  key={key}
                  id={cardId(key)}
                  className="scroll-mt-4"
                  onMouseEnter={() => setSelected(key)}
                >
                  <SiteResultCard
                    site={site}
                    href={hrefOf(site)}
                    showOrg={!state.org}
                    active={key === selected}
                  />
                </li>
              );
            })}
          </ul>
          {search.more && (
            <button
              type="button"
              onClick={search.more}
              disabled={search.loadingMore}
              className={cn(
                BUTTON,
                'self-center border border-site-line bg-site-surface hover:border-site-brand'
              )}
            >
              {search.loadingMore && <Spinner className="h-4 w-4" />}
              Afficher plus
            </button>
          )}
        </div>
      </div>
    );
  }

  const map = tiles && found && (
    <div
      className={cn('flex flex-col gap-3 lg:sticky lg:top-4', view === 'list' && 'max-lg:hidden')}
    >
      <SitesMap
        sites={search.sites}
        tiles={tiles}
        selected={selected}
        onSelect={select}
        className="h-[60vh] rounded-[20px] border border-site-line lg:h-[min(calc(100vh-2rem),40rem)]"
      />
      {chosen && (
        <div className="lg:hidden">
          <SiteResultCard site={chosen} href={hrefOf(chosen)} showOrg={!state.org} />
        </div>
      )}
    </div>
  );

  if (!map) return list;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      {list}
      {map}
    </div>
  );
}
