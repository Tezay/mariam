import { useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { sitesApi, type SiteResultList } from '@/lib/api/sites';

export interface FirstResults {
  query: string;
  results: SiteResultList;
}

export function useSiteSearch(
  query: URLSearchParams,
  first: FirstResults | null,
  enabled: boolean
) {
  const key = query.toString();
  const perPage = Number(query.get('per_page'));
  const search = useInfiniteQuery({
    queryKey: ['site-search', key],
    queryFn: ({ pageParam, signal }) => {
      const page = new URLSearchParams(query);
      page.set('page', String(pageParam));
      return sitesApi.search(page, signal);
    },
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.length * perPage < last.total_count ? pages.length + 1 : undefined,
    initialData: first?.query === key ? { pages: [first.results], pageParams: [1] } : undefined,
    placeholderData: keepPreviousData,
    enabled,
  });
  const pages = search.data?.pages;
  const sites = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages]);
  return {
    sites,
    total: pages?.[0]?.total_count ?? 0,
    loading: search.isPending,
    updating: search.isPlaceholderData,
    failed: search.isError,
    more: search.hasNextPage ? () => void search.fetchNextPage() : null,
    loadingMore: search.isFetchingNextPage,
  };
}
