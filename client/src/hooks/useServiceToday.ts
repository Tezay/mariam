import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { closuresApi } from '@/lib/api/closures';
import { sitesApi, type SiteRef } from '@/lib/api/sites';
import { nowInstant, parisToday } from '@/lib/date-utils';
import { getServiceStatus } from '@/lib/service-utils';

/** The site today, followed as the clock turns: its hours, and the closure it is under. */
export function useServiceToday(site: SiteRef) {
  const [now, setNow] = useState(nowInstant);
  useEffect(() => {
    const id = setInterval(() => setNow(nowInstant()), 60_000);
    return () => clearInterval(id);
  }, []);
  const today = parisToday(now);

  const own = useQuery({
    queryKey: ['site', site.org, site.site],
    queryFn: () => sitesApi.getOwn(site),
  });
  const closures = useQuery({
    queryKey: ['calendar-closures', site.org, site.site, today, today],
    queryFn: () => closuresApi.list(site, { from: today, to: today }),
  });

  const closure = closures.data?.[0] ?? null;
  const status =
    own.data && closures.data && !closure
      ? getServiceStatus(own.data.service_hours, own.data.service_days, now)
      : null;

  return {
    today,
    site: own.data,
    closure,
    /** Null until both are known, and on a day the site is closed. */
    status,
    isLoading: own.isPending || closures.isPending,
    error: own.isLoadingError ? own.error : closures.isLoadingError ? closures.error : null,
    retry: () => {
      void own.refetch();
      void closures.refetch();
    },
  };
}
