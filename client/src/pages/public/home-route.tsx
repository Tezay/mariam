import { data, Link, redirect } from 'react-router';
import type { OrgSummary } from '@/lib/api/sites';
import { fetchOrgs, fetchSiteSearch, publicOrigin } from '@/lib/api/public.server';
import { footerLinks, mapTiles } from '@/lib/runtime-config.server';
import { PublicError } from './PublicError';
import { PublicFooter } from './PublicFooter';
import { PublicQueryProvider } from './PublicQueryProvider';
import { revalidateOnNewPath } from './revalidate';
import { FilterBar } from './search/FilterBar';
import { apiQuery, facetsChosen, isFiltered, readFilters } from './search/search-params';
import { SearchField } from './search/SearchField';
import { DishResults } from './search/DishResults';
import { SearchResults } from './search/SearchResults';
import { FavoriteSites } from './favorites/FavoriteSites';
import { SiteRow } from './search/SiteTile';
import { useSearchState } from './search/use-search-state';
import { useServings } from './search/use-servings';
import { pageMeta } from './seo/meta';
import type { Route } from './+types/home-route';

const PAGE_SIZE = 20;
const POPULAR = new URLSearchParams({ sort: 'popular', per_page: '8' });
const DESCRIPTION =
  'Menus du jour, horaires et infos pratiques des restaurants qui utilisent Mariam.';

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const filters = readFilters(url.searchParams);
  const query = apiQuery(filters, { perPage: PAGE_SIZE });
  let organizations, popular, results;
  try {
    [organizations, popular, results] = await Promise.all([
      fetchOrgs(request),
      // The page stands without its suggestions.
      fetchSiteSearch(request, POPULAR).catch(() => null),
      isFiltered(filters) ? fetchSiteSearch(request, query) : null,
    ]);
  } catch (error) {
    console.error(error);
    throw data('unavailable', { status: 503 });
  }
  if (organizations.length === 0) throw data('organization', { status: 404 });
  if (organizations.length === 1) throw redirect(`/${organizations[0].slug}${url.search}`);
  return {
    organizations,
    popular: popular?.items ?? [],
    first: results && { query: query.toString(), results },
    tiles: mapTiles(),
    footerLinks: footerLinks(),
    url: `${publicOrigin(request)}/`,
  };
}

// Once the page is up, the search fetches its own results.
export const shouldRevalidate = revalidateOnNewPath;

export const meta: Route.MetaFunction = ({ loaderData }) =>
  loaderData
    ? pageMeta({
        title: 'Mariam : le menu de votre resto, avant d\u2019y aller',
        description: DESCRIPTION,
        url: loaderData.url,
        siteName: 'Mariam',
      })
    : [{ title: 'Mariam' }];

function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => /^\p{L}/u.test(word));
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

function cityList(cities: string[]): string {
  return cities.length > 3 ? `${cities.slice(0, 3).join(', ')}…` : cities.join(', ');
}

function OrgCard({ org }: { org: OrgSummary }) {
  const count = `${org.site_count}\u00a0${org.site_count === 1 ? 'restaurant' : 'restaurants'}`;
  return (
    <Link
      to={`/${org.slug}`}
      className="flex items-center gap-3.5 rounded-[20px] border border-site-line bg-site-surface p-3.5 transition-colors hover:border-site-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand"
    >
      <span
        aria-hidden
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-site-brand-solid text-base font-extrabold text-white"
      >
        {initials(org.name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-bold">{org.name}</span>
        <span className="truncate text-[0.8125rem] text-site-subtle">
          {[count, cityList(org.cities)].filter(Boolean).join(' · ')}
        </span>
        {org.serving_count > 0 && (
          <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-site-ok">
            <span aria-hidden className="h-2 w-2 rounded-full bg-site-ok" />
            {org.serving_count}&nbsp;{org.serving_count === 1 ? 'ouvert' : 'ouverts'} en ce moment
          </span>
        )}
      </span>
    </Link>
  );
}

function Home({ loaderData }: Pick<Route.ComponentProps, 'loaderData'>) {
  const { organizations, popular, first, tiles } = loaderData;
  const state = useSearchState({ first, perPage: PAGE_SIZE, always: false });
  const servings = useServings(facetsChosen(state.filters) ? '' : state.filters.q);
  const covers = popular.flatMap((site) => (site.cover_url ? [site.cover_url] : [])).slice(0, 6);

  return (
    <div className="public-page flex min-h-screen flex-col">
      <header className="relative isolate overflow-hidden bg-site-brand-solid text-white">
        {covers.length > 0 && (
          <div aria-hidden className="absolute inset-0 -z-10 grid grid-cols-3 lg:grid-cols-6">
            {covers.map((cover) => (
              <img key={cover} src={cover} alt="" className="h-full w-full object-cover" />
            ))}
          </div>
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-site-brand-solid/85" />
        <div aria-hidden className="site-dots absolute inset-0 -z-10 text-white/10" />
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 pb-12 pt-16 text-center lg:gap-8 lg:pb-16 lg:pt-24">
          <div className="flex flex-col gap-3">
            <h1 className="text-[2rem] font-extrabold leading-[1.05] tracking-tight lg:text-6xl">
              Le menu de votre resto, avant d&rsquo;y aller
            </h1>
            <p className="text-base text-white/85 lg:text-xl">{DESCRIPTION}</p>
          </div>
          <div className="w-full text-left">
            <SearchField state={state} large />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 px-4 py-8 lg:px-6 lg:py-10">
        <FilterBar filters={state.filters} onChange={(next) => state.update(next)} />
        {state.searching ? (
          <>
            <SearchResults
              state={state}
              tiles={tiles}
              everywhere={false}
              quietWhenEmpty={servings.items.length > 0}
            />
            <DishResults servings={servings} showOrg />
          </>
        ) : (
          <>
            <FavoriteSites showOrg />
            {popular.length > 0 && <SiteRow title="À découvrir" sites={popular} showOrg />}
            <section aria-label="Organisations" className="pt-2">
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
                {organizations.map((org) => (
                  <li key={org.slug}>
                    <OrgCard org={org} />
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
      <PublicFooter links={loaderData.footerLinks} />
    </div>
  );
}

export default function HomeRoute({ loaderData }: Route.ComponentProps) {
  return (
    <PublicQueryProvider>
      <Home loaderData={loaderData} />
    </PublicQueryProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <PublicError error={error} />;
}
