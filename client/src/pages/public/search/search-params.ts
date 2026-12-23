import type { Formula, PaymentMethod } from '@/lib/api/sites';
import { FORMULAS, PAYMENT_OPTIONS, SERVICES, type Service } from '@/lib/site-profile';

export const SORTS = [
  { id: 'relevance', label: 'Pertinence' },
  { id: 'distance', label: 'Distance' },
  { id: 'name', label: 'Nom' },
  { id: 'city', label: 'Ville' },
] as const;

export type Sort = (typeof SORTS)[number]['id'];
export type Position = readonly [lat: number, lon: number];

export interface SearchFilters {
  q: string;
  formula: Formula[];
  payment: PaymentMethod[];
  service: Service[];
  pmr: boolean;
  openNow: boolean;
  sort: Sort | null;
}

export const NO_FILTERS: SearchFilters = {
  q: '',
  formula: [],
  payment: [],
  service: [],
  pmr: false,
  openNow: false,
  sort: null,
};

function known<T extends string>(values: string[], choices: readonly { id: T }[]): T[] {
  return choices.map((choice) => choice.id).filter((id) => values.includes(id));
}

export function readFilters(params: URLSearchParams): SearchFilters {
  const sort = params.get('sort');
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    formula: known(params.getAll('formula'), FORMULAS),
    payment: known(params.getAll('payment'), PAYMENT_OPTIONS),
    service: known(params.getAll('service'), SERVICES),
    pmr: params.get('pmr') === 'true',
    openNow: params.get('open_now') === 'true',
    sort: SORTS.find((choice) => choice.id === sort)?.id ?? null,
  };
}

/** Choices that narrow the restaurants only, not the dishes. */
export function facetsChosen(filters: SearchFilters): boolean {
  return (
    filters.formula.length > 0 ||
    filters.payment.length > 0 ||
    filters.service.length > 0 ||
    filters.pmr ||
    filters.openNow
  );
}

export function isFiltered(filters: SearchFilters): boolean {
  return filters.q !== '' || facetsChosen(filters);
}

/** The page's address: what a shared link must reproduce, so never the visitor's position. */
export function pageParams(filters: SearchFilters, base?: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(base);
  for (const key of ['q', 'formula', 'payment', 'service', 'pmr', 'open_now', 'sort']) {
    params.delete(key);
  }
  if (filters.q) params.set('q', filters.q);
  for (const value of filters.formula) params.append('formula', value);
  for (const value of filters.payment) params.append('payment', value);
  for (const value of filters.service) params.append('service', value);
  if (filters.pmr) params.set('pmr', 'true');
  if (filters.openNow) params.set('open_now', 'true');
  if (filters.sort) params.set('sort', filters.sort);
  return params;
}

interface Scope {
  org?: string;
  near?: Position | null;
  perPage: number;
}

export function apiQuery(filters: SearchFilters, { org, near, perPage }: Scope): URLSearchParams {
  const query = pageParams(filters);
  query.delete('pmr');
  if (filters.pmr) query.set('wheelchair_access', 'true');
  // A shared link may ask for the distance without the position that went with it.
  if (filters.sort === 'distance' && !near) query.delete('sort');
  if (org) query.set('org', org);
  if (near) query.set('near', `${near[0]},${near[1]}`);
  query.set('per_page', String(perPage));
  return query;
}
