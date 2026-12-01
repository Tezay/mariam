import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { CatalogPeriod, IdlePeriod } from '@/lib/api/dishes';

export interface CatalogFilters {
  q: string;
  /** Dishes served for the first time within the period. */
  newOnly: boolean;
  categoryIds: number[];
  tagIds: string[];
  certIds: string[];
  /** Dishes voted on within the period. */
  rated: boolean;
  noPhoto: boolean;
  /** Not served for this long, or never since added. */
  idle: IdlePeriod | null;
  period: CatalogPeriod;
  sort: string;
  /** Null means "whatever suits this criterion", resolved by the server. */
  order: 'asc' | 'desc' | null;
}

const PERIODS: CatalogPeriod[] = ['all', '7d', '30d', '90d', '12m'];
const IDLE_PERIODS: IdlePeriod[] = ['1m', '3m', '6m'];

export const IDLE_LABELS: Record<IdlePeriod, string> = {
  '1m': '1 mois',
  '3m': '3 mois',
  '6m': '6 mois',
};

export const PERIOD_LABELS: Record<CatalogPeriod, string> = {
  all: 'Depuis le début',
  '12m': '12 derniers mois',
  '90d': '90 derniers jours',
  '30d': '30 derniers jours',
  '7d': '7 derniers jours',
};

/** What the closed control shows, beside the word it qualifies. */
export const PERIOD_SHORT: Record<CatalogPeriod, string> = {
  all: 'Tout',
  '12m': '12 m',
  '90d': '90 j',
  '30d': '30 j',
  '7d': '7 j',
};

export const PERIOD_ORDER: CatalogPeriod[] = ['all', '12m', '90d', '30d', '7d'];

function csv(raw: string | null): string[] {
  return (raw ?? '').split(',').filter(Boolean);
}

function numbers(raw: string | null): number[] {
  return csv(raw).map(Number).filter(Number.isInteger);
}

export function useCatalogFilters(defaultSort: string) {
  const [params, setParams] = useSearchParams();

  const filters: CatalogFilters = useMemo(() => {
    const period = params.get('period') as CatalogPeriod | null;
    const order = params.get('order');
    const idle = params.get('idle') as IdlePeriod | null;
    return {
      q: params.get('q') ?? '',
      newOnly: params.get('new') === '1',
      categoryIds: numbers(params.get('categories')),
      tagIds: csv(params.get('tags')),
      certIds: csv(params.get('certs')),
      rated: params.get('rated') === '1',
      noPhoto: params.get('photo') === 'missing',
      idle: idle && IDLE_PERIODS.includes(idle) ? idle : null,
      period: period && PERIODS.includes(period) ? period : 'all',
      sort: params.get('sort') ?? defaultSort,
      order: order === 'asc' || order === 'desc' ? order : null,
    };
  }, [params, defaultSort]);

  const patch = useCallback(
    (next: Partial<CatalogFilters>) => {
      setParams(
        (current) => {
          const draft = new URLSearchParams(current);
          const write = (key: string, value: string | null) => {
            if (value) draft.set(key, value);
            else draft.delete(key);
          };
          if ('q' in next) write('q', next.q ?? null);
          if ('newOnly' in next) write('new', next.newOnly ? '1' : null);
          if ('categoryIds' in next) write('categories', (next.categoryIds ?? []).join(','));
          if ('tagIds' in next) write('tags', (next.tagIds ?? []).join(','));
          if ('certIds' in next) write('certs', (next.certIds ?? []).join(','));
          if ('rated' in next) write('rated', next.rated ? '1' : null);
          if ('noPhoto' in next) write('photo', next.noPhoto ? 'missing' : null);
          if ('idle' in next) write('idle', next.idle ?? null);
          if ('period' in next)
            write('period', next.period === 'all' ? null : (next.period ?? null));
          if ('sort' in next) write('sort', next.sort ?? null);
          if ('order' in next) write('order', next.order ?? null);
          return draft;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  /** Everything the Filters popover holds, which is what its badge counts. */
  const activeCount =
    filters.categoryIds.length +
    filters.tagIds.length +
    filters.certIds.length +
    (filters.newOnly ? 1 : 0) +
    (filters.rated ? 1 : 0) +
    (filters.noPhoto ? 1 : 0) +
    (filters.idle ? 1 : 0);

  const clear = useCallback(
    () =>
      patch({
        categoryIds: [],
        tagIds: [],
        certIds: [],
        newOnly: false,
        rated: false,
        noPhoto: false,
        idle: null,
      }),
    [patch]
  );

  return { filters, patch, activeCount, clear };
}
