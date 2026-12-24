import { useEffect } from 'react';
import { data } from 'react-router';
import {
  fetchOrgNews,
  fetchOrgOverview,
  fetchOrgs,
  fetchSiteSearch,
} from '@/lib/api/public.server';
import { parisToday } from '@/lib/date-utils';
import { footerLinks, mapTiles } from '@/lib/runtime-config.server';
import { trackPageView } from '@/lib/telemetry';
import { NewsSection } from './menu/NewsSection';
import { PublicFooter } from './PublicFooter';
import { revalidateOnNewPath } from './revalidate';
import { OrgHero } from './org/OrgHero';
import { OrgQuality } from './org/OrgQuality';
import { FilterBar } from './search/FilterBar';
import { apiQuery, facetsChosen, readFilters } from './search/search-params';
import { SearchField } from './search/SearchField';
import { DishResults } from './search/DishResults';
import { SearchResults } from './search/SearchResults';
import { useSearchState } from './search/use-search-state';
import { useServings } from './search/use-servings';
import { organizationJsonLd, siteName } from './seo/jsonld';
import { pageMeta } from './seo/meta';
import { tenantOf, useTenant } from './tenant';
import { tenantContext } from './tenant.server';
import type { Route } from './+types/org-route';

// Every site of an organization at once, for its map.
const PAGE_SIZE = 200;

export async function loader({ request, context }: Route.LoaderArgs) {
  const { organization } = context.get(tenantContext);
  const query = apiQuery(readFilters(new URL(request.url).searchParams), {
    org: organization.slug,
    perPage: PAGE_SIZE,
  });
  let overview, results, news, organizations;
  try {
    [overview, results, news, organizations] = await Promise.all([
      fetchOrgOverview(request, organization.slug),
      fetchSiteSearch(request, query),
      // The page stands without these two.
      fetchOrgNews(request, organization.slug).catch(() => []),
      fetchOrgs(request).catch(() => []),
    ]);
  } catch (error) {
    console.error(error);
    throw data('unavailable', { status: 503 });
  }
  if (!overview) throw data('organization', { status: 404 });
  return {
    overview,
    first: { query: query.toString(), results },
    news,
    everywhere: organizations.length > 1,
    tiles: mapTiles(),
    footerLinks: footerLinks(),
    now: Date.now(),
  };
}

// Once the page is up, the search fetches its own results.
export const shouldRevalidate = revalidateOnNewPath;

export const meta: Route.MetaFunction = ({ matches, loaderData }) => {
  const tenant = tenantOf(matches);
  if (!tenant || !loaderData) return [{ title: 'Mariam' }];
  const org = tenant.organization.name;
  const { overview } = loaderData;
  const url = `${tenant.origin}/${tenant.organization.slug}`;
  const restaurants =
    overview.site_count === 1 ? 'du restaurant' : `des ${overview.site_count} restaurants`;
  const where = overview.cities.length > 0 ? `, à ${overview.cities.join(', ')}` : '';
  return [
    ...pageMeta({
      title: `Menus ${org} : les restaurants et leur menu du jour`,
      description: `Menu du jour, horaires et infos pratiques ${restaurants} de ${org}${where}.`,
      url,
      siteName: siteName(org),
      image: overview.sites.find((site) => site.cover_url)?.cover_url,
    }),
    { 'script:ld+json': organizationJsonLd({ name: org, url, sites: overview.sites }) },
  ];
};

const today = (now: number) => parisToday(new Date(now));

export default function OrgRoute({ loaderData }: Route.ComponentProps) {
  const { organization } = useTenant();
  const { overview, first, news, everywhere, tiles, now } = loaderData;
  const state = useSearchState({ org: organization.slug, first, perPage: PAGE_SIZE, always: true });
  const servings = useServings(
    facetsChosen(state.filters) ? '' : state.filters.q,
    organization.slug
  );
  useEffect(() => {
    trackPageView('sites', organization.slug);
  }, [organization.slug]);

  return (
    <div className="public-page flex min-h-screen flex-col">
      <OrgHero org={organization} overview={overview} everywhere={everywhere} />
      {/* A phone looks for its restaurant first; a computer shows the dishes' quality in the hero. */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-8 px-4 py-6 lg:px-6 lg:py-8">
        <div className="order-2 empty:hidden lg:hidden">
          <OrgQuality menus={overview.quality.menus} />
        </div>
        <section className="order-1 flex flex-col gap-4">
          <h2 className="sr-only">Les restaurants</h2>
          <SearchField state={state} />
          <FilterBar filters={state.filters} onChange={(next) => state.update(next)} />
          <SearchResults
            state={state}
            tiles={tiles}
            everywhere={everywhere}
            quietWhenEmpty={servings.items.length > 0}
          />
          <DishResults servings={servings} showOrg={false} />
        </section>
        <div className="order-3 empty:hidden">
          <NewsSection news={news} today={today(now)} title="Actualités des restaurants" />
        </div>
      </main>
      <PublicFooter links={loaderData.footerLinks} />
    </div>
  );
}
