import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { LocateFixed, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import type { SiteResult } from '@/lib/api/sites';
import { cn } from '@/lib/utils';
import { useFavoriteSites } from '../favorites/use-favorite-sites';
import { DishResults } from '../search/DishResults';
import { SiteResultCard } from '../search/SiteResultCard';
import { siteKey } from '../search/result-view';
import { usePosition } from '../search/use-position';
import { useServings } from '../search/use-servings';
import { useSiteSearch } from '../search/use-site-search';

const SHOWN = 8;
const TYPING_PAUSE_MS = 300;
const CHIP =
  'flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand';
const IDLE = 'border-site-line bg-site-surface hover:border-site-brand';
const ACTIVE = 'border-site-brand-solid bg-site-brand-soft text-site-brand';

interface SiteSearchPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  org: { slug: string; name: string };
}

function SiteList({
  title,
  sites,
  showOrg,
  children,
}: {
  title: string;
  sites: SiteResult[];
  showOrg: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[0.9375rem] font-bold">{title}</h2>
      <ul className="flex flex-col gap-2">
        {sites.map((site) => (
          <li key={siteKey(site)}>
            <SiteResultCard site={site} href={`/${siteKey(site)}`} showOrg={showOrg} />
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

export function SiteSearchPanel({ open, onOpenChange, org }: SiteSearchPanelProps) {
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [everywhere, setEverywhere] = useState(false);
  const position = usePosition();
  useEffect(() => {
    const timer = setTimeout(() => setQ(draft.trim()), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  const scope = everywhere ? undefined : org.slug;
  const searching = q !== '' || position.position !== null;
  const query = new URLSearchParams({ per_page: String(SHOWN) });
  if (q) query.set('q', q);
  if (scope) query.set('org', scope);
  if (position.position) query.set('near', position.position.join(','));
  const search = useSiteSearch(query, null, open && searching);
  const favorites = useFavoriteSites();
  const servings = useServings(open ? q : '', scope);

  const all = new URLSearchParams(q ? { q } : {});
  const allHref = everywhere ? `/?${all}` : `/${org.slug}?${all}`;
  const nothing = !search.loading && search.total === 0 && servings.items.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden border-site-line bg-site-surface p-0 text-site-text max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:top-[8vh] sm:max-h-[84vh] sm:max-w-xl sm:translate-y-0 sm:rounded-3xl"
        // Links inside lead to another page: the panel closes with them.
        onClickCapture={(event) => {
          if ((event.target as Element).closest('a')) onOpenChange(false);
        }}
      >
        <DialogTitle className="sr-only">Rechercher un restaurant ou un plat</DialogTitle>
        <div className="flex flex-col gap-3 border-b border-site-line p-3 pr-12">
          <label className="relative">
            <span className="sr-only">Restaurant, ville ou plat</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-site-subtle"
            />
            <input
              type="search"
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={100}
              placeholder="Restaurant, ville ou plat"
              className="h-12 w-full rounded-2xl border-2 border-site-brand-solid bg-site-surface pl-11 pr-4 text-base placeholder:text-site-subtle focus:outline-none"
            />
          </label>
          <div role="group" aria-label="Où chercher" className="flex gap-2">
            <button
              type="button"
              aria-pressed={!everywhere}
              onClick={() => setEverywhere(false)}
              className={cn(CHIP, everywhere ? IDLE : ACTIVE)}
            >
              {org.name}
            </button>
            <button
              type="button"
              aria-pressed={everywhere}
              onClick={() => setEverywhere(true)}
              className={cn(CHIP, everywhere ? ACTIVE : IDLE)}
            >
              Partout
            </button>
            <button
              type="button"
              aria-pressed={position.status === 'located'}
              onClick={position.position ? position.forget : position.locate}
              className={cn(CHIP, 'ml-auto', position.position ? ACTIVE : IDLE)}
            >
              {position.status === 'locating' ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <LocateFixed aria-hidden className="h-3.5 w-3.5" />
              )}
              <span className="max-sm:sr-only">Autour de moi</span>
            </button>
          </div>
          {position.status === 'unavailable' && (
            <p role="status" className="text-[0.8125rem] font-semibold text-site-danger">
              Position indisponible&nbsp;: autorisez-la dans votre navigateur, ou cherchez une
              ville.
            </p>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
          {!searching ? (
            <>
              <p className="px-1 text-sm text-site-subtle">
                Cherchez un restaurant, une ville ou un plat des menus à venir.
              </p>
              {favorites.length > 0 && (
                <SiteList title="Mes restaurants" sites={favorites} showOrg />
              )}
            </>
          ) : search.loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="h-6 w-6 text-site-brand" />
            </div>
          ) : search.failed && search.sites.length === 0 && servings.items.length === 0 ? (
            <p role="status" className="py-8 text-center font-bold">
              La recherche est indisponible pour le moment. Réessayez dans un instant.
            </p>
          ) : nothing ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="font-bold">
                {q
                  ? `Rien ne correspond à «\u00a0${q}\u00a0»${everywhere ? '' : ` chez ${org.name}`}`
                  : 'Aucun restaurant autour de vous'}
              </p>
              {!everywhere && (
                <button
                  type="button"
                  onClick={() => setEverywhere(true)}
                  className="text-sm font-bold text-site-brand"
                >
                  Chercher partout
                </button>
              )}
            </div>
          ) : (
            <>
              {search.total > 0 && (
                <SiteList title="Restaurants" sites={search.sites} showOrg={everywhere}>
                  {search.total > search.sites.length && (
                    <Link
                      to={allHref}
                      className="self-start py-2 text-sm font-bold text-site-brand"
                    >
                      Voir les {search.total}&nbsp;restaurants
                    </Link>
                  )}
                </SiteList>
              )}
              <DishResults servings={servings} showOrg={everywhere} compact />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
