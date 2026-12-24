import { useQuery } from '@tanstack/react-query';
import { menusApi } from '@/lib/api/menus';
import { closuresApi } from '@/lib/api/closures';
import { newsApi } from '@/lib/api/news';
import { sitesApi } from '@/lib/api/sites';
import { addDays, parisToday } from '@/lib/date-utils';
import type { SitePage } from './menu-types';

const REFRESH_MS = 5 * 60 * 1000;

export const PUBLIC_REFRESH = {
  refetchInterval: REFRESH_MS,
  refetchOnWindowFocus: true,
  staleTime: REFRESH_MS,
  // A day just chosen waits behind a spinner: keep trying.
  retry: 10,
  retryDelay: 2000,
};

/** What the TV display shows; it stays on screen through a failed refresh. */
export function usePublicMenu(
  org: string,
  site: string,
  initial: { data: SitePage; fetchedAt: number }
) {
  return useQuery<SitePage>({
    queryKey: ['public-menu', org, site],
    queryFn: async () => {
      const today = parisToday();
      const [details, menus, news, closures] = await Promise.all([
        sitesApi.get(org, site),
        menusApi.listPublished({ org, site }, today, addDays(today, 1)),
        newsApi.listUpcoming({ org, site }, 'tv', today),
        closuresApi.listPublished({ org, site }),
      ]);
      return { site: details, menus, news, closures };
    },
    initialData: initial.data,
    initialDataUpdatedAt: initial.fetchedAt,
    ...PUBLIC_REFRESH,
    // A screen nobody touches may report its page as hidden.
    refetchIntervalInBackground: true,
  });
}
