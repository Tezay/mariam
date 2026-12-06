import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { sitesApi } from '@/lib/api/sites';
import type { SiteResult } from '@/lib/api/sites';
import { FAVORITES_MAX, useFavorites } from '@/lib/favorites';
import { siteKey } from '../search/result-view';

/** The visitor's favourite sites, in the order they added them. */
export function useFavoriteSites(): SiteResult[] {
  const { favorites } = useFavorites();
  const query = new URLSearchParams(favorites.map((key) => ['site', key]));
  query.set('per_page', String(FAVORITES_MAX));
  const { data } = useQuery({
    queryKey: ['favorite-sites', query.toString()],
    queryFn: ({ signal }) => sitesApi.search(query, signal),
    enabled: favorites.length > 0,
    placeholderData: keepPreviousData,
  });

  const rank = new Map(favorites.map((key, index) => [key, index]));
  return (data?.items ?? [])
    .filter((site) => rank.has(siteKey(site)))
    .sort((a, b) => (rank.get(siteKey(a)) ?? 0) - (rank.get(siteKey(b)) ?? 0));
}
