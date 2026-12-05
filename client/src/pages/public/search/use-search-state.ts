import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  apiQuery,
  isFiltered,
  NO_FILTERS,
  pageParams,
  readFilters,
  type SearchFilters,
  type Sort,
} from './search-params';
import { usePosition } from './use-position';
import { useSiteSearch, type FirstResults } from './use-site-search';

const TYPING_PAUSE_MS = 300;

interface Options {
  org?: string;
  first: FirstResults | null;
  perPage: number;
  /** Whether results show before the visitor searches, filters or locates. */
  always: boolean;
}

/** The search a page shows: its filters live in the address, the typed text and position here. */
export function useSearchState({ org, first, perPage, always }: Options) {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const view: 'list' | 'map' = params.get('view') === 'map' ? 'map' : 'list';
  const position = usePosition();

  const update = (next: SearchFilters, base = params) =>
    setParams(pageParams(next, base), { replace: true, preventScrollReset: true });

  const [draft, setDraft] = useState(filters.q);
  const [shownQ, setShownQ] = useState(filters.q);
  if (filters.q !== shownQ) {
    setShownQ(filters.q);
    if (draft.trim() !== filters.q) setDraft(filters.q);
  }
  useEffect(() => {
    const q = draft.trim();
    if (q === filters.q) return;
    const timer = setTimeout(() => update({ ...filters, q }), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  });

  const searching = always || isFiltered(filters) || position.position !== null;
  const query = apiQuery(filters, { org, near: position.position, perPage });
  const search = useSiteSearch(query, first, searching);

  const sorts: Sort[] = [
    ...(filters.q ? (['relevance'] as const) : []),
    ...(position.position ? (['distance'] as const) : []),
    'name',
    'city',
  ];
  const defaultSort: Sort = filters.q ? 'relevance' : position.position ? 'distance' : 'name';

  return {
    org,
    filters,
    update,
    draft,
    setDraft,
    clear: () => {
      setDraft('');
      update(NO_FILTERS);
    },
    position,
    searching,
    search,
    sorts,
    defaultSort,
    view,
    setView: (next: 'list' | 'map') => {
      const base = new URLSearchParams(params);
      if (next === 'map') base.set('view', 'map');
      else base.delete('view');
      update(filters, base);
    },
  };
}

export type SearchState = ReturnType<typeof useSearchState>;
