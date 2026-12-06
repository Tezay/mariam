import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { servingsApi } from '@/lib/api/servings';

const SERVINGS_SHOWN = 50;
const MIN_LENGTH = 2;

/** Where and when the dishes named by `q` are served; nothing under two characters. */
export function useServings(q: string, org?: string) {
  const long = q.length >= MIN_LENGTH;
  const query = new URLSearchParams({ q, per_page: String(SERVINGS_SHOWN) });
  if (org) query.set('org', org);
  const { data } = useQuery({
    queryKey: ['servings', query.toString()],
    queryFn: ({ signal }) => servingsApi.search(query, signal),
    enabled: long,
    placeholderData: keepPreviousData,
  });
  return long && data ? data : { items: [], total_count: 0 };
}
