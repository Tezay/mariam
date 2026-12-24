import { useMemo } from 'react';
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import { useSiteRef } from '@/contexts/SiteContext';
import { menusApi, type Menu } from '@/lib/api/menus';
import { sitesApi } from '@/lib/api/sites';
import { isDated, newsApi, News } from '@/lib/api/news';
import { closuresApi, type Closure } from '@/lib/api/closures';
import { addDays, getMondayOf } from '@/lib/date-utils';

export interface DayData {
  date: string;
  menu: Menu | null;
  events: News[];
  closure: Closure | null;
}

export type CalendarData = Record<string, DayData>;

function weekMondays(rangeStart: string, rangeEnd: string): string[] {
  const mondays: string[] = [];
  for (let cursor = getMondayOf(rangeStart); cursor <= rangeEnd; cursor = addDays(cursor, 7)) {
    mondays.push(cursor);
  }
  return mondays;
}

interface UseCalendarDataResult {
  data: CalendarData;
  isLoading: boolean;
  error: unknown;
  reload: () => void;
  serviceDays: number[]; // 0 is Monday
}

// Other pages write what the calendar shows: opening it always reads again.
const FRESHNESS = { staleTime: 60_000, refetchOnMount: 'always' } as const;
const NO_SERVICE_DAYS: number[] = [];

export function useCalendarData(rangeStart: string, rangeEnd: string): UseCalendarDataResult {
  const queryClient = useQueryClient();
  const site = useSiteRef();

  const mondays = useMemo(() => weekMondays(rangeStart, rangeEnd), [rangeStart, rangeEnd]);

  // A year would take 50+ week requests, and the year view shows no menu.
  const skipMenus = mondays.length > 8;
  const fetchedMondays = skipMenus ? [] : mondays;

  const weekResults = useQueries({
    queries: fetchedMondays.map((monday) => ({
      queryKey: ['calendar-week', site.org, site.site, monday],
      // Keyed by date: in an array, a menu added early in the week would shift the
      // others, and each would look new to an editor holding unsaved changes.
      queryFn: async () => {
        const menus = await menusApi.list(site, monday, addDays(monday, 6));
        return Object.fromEntries(menus.map((menu) => [menu.date, menu]));
      },
      ...FRESHNESS,
    })),
  });

  const siteQuery = useQuery({
    queryKey: ['site', site.org, site.site],
    queryFn: () => sitesApi.getOwn(site),
    ...FRESHNESS,
  });

  const range = { from: rangeStart, to: rangeEnd };
  const eventsQuery = useQuery({
    queryKey: ['calendar-events', site.org, site.site, rangeStart, rangeEnd],
    queryFn: async () =>
      (await newsApi.list(site, { sort: 'date', per_page: 200, ...range })).items,
    ...FRESHNESS,
  });

  const closuresQuery = useQuery({
    queryKey: ['calendar-closures', site.org, site.site, rangeStart, rangeEnd],
    queryFn: () => closuresApi.list(site, range),
    ...FRESHNESS,
  });

  const weekSignature = weekResults.map((r) => r.dataUpdatedAt).join('|');
  const serviceDays = siteQuery.data?.service_days ?? NO_SERVICE_DAYS;

  const data = useMemo(() => {
    const result: CalendarData = {};
    const dayOf = (date: string) =>
      (result[date] ??= { date, menu: null, events: [], closure: null });

    fetchedMondays.forEach((monday, index) => {
      const menus = weekResults[index].data;
      for (let offset = 0; offset < 7; offset += 1) {
        const date = addDays(monday, offset);
        dayOf(date).menu = menus?.[date] ?? null;
      }
    });
    for (const event of (eventsQuery.data ?? []).filter(isDated)) {
      dayOf(event.date).events.push(event);
    }
    for (const closure of closuresQuery.data ?? []) {
      for (let date = closure.start_date; date <= closure.end_date; date = addDays(date, 1)) {
        dayOf(date).closure ??= closure;
      }
    }
    return result;
    // Query data is tracked via the *UpdatedAt signatures, keeping the result stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekSignature, eventsQuery.dataUpdatedAt, closuresQuery.dataUpdatedAt, rangeStart, rangeEnd]);

  const queries = [...weekResults, siteQuery, eventsQuery, closuresQuery];
  const isLoading = queries.some((query) => query.isPending);
  // A failed refresh leaves the data, and the unsaved changes made on it, on screen.
  const error = queries.find((query) => query.isLoadingError)?.error ?? null;

  const reload = () => {
    queryClient.invalidateQueries({ queryKey: ['calendar-week'] });
    queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
    queryClient.invalidateQueries({ queryKey: ['calendar-closures'] });
  };

  return {
    data,
    isLoading,
    error,
    reload,
    serviceDays,
  };
}
