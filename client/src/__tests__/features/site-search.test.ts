import { describe, it, expect } from 'vitest';
import type { SiteResult } from '@/lib/api/sites';
import { revalidateOnNewPath } from '@/pages/public/revalidate';
import { distanceLabel, resultStatus } from '@/pages/public/search/result-view';
import {
  apiQuery,
  facetsChosen,
  isFiltered,
  NO_FILTERS,
  pageParams,
  readFilters,
} from '@/pages/public/search/search-params';

describe('facetsChosen', () => {
  it('counts the choices that narrow restaurants, not the words', () => {
    const words = { ...NO_FILTERS, q: 'poulet' };
    expect([isFiltered(words), facetsChosen(words)]).toEqual([true, false]);
    expect(facetsChosen({ ...words, pmr: true })).toBe(true);
    expect(facetsChosen({ ...NO_FILTERS, sort: 'distance' })).toBe(false);
  });
});

describe('readFilters', () => {
  it('keeps the known values, in the order of their lists', () => {
    const filters = readFilters(
      new URLSearchParams(
        'q=+cafet+&formula=quick_service&formula=canteen&formula=cafeteria&pmr=true&sort=price'
      )
    );
    expect(filters).toEqual({
      ...NO_FILTERS,
      q: 'cafet',
      formula: ['cafeteria', 'quick_service'],
      pmr: true,
    });
  });
});

describe('pageParams', () => {
  it('rewrites the search and leaves the rest of the address alone', () => {
    const params = pageParams(
      { ...NO_FILTERS, q: 'nord', service: ['wifi'], openNow: true },
      new URLSearchParams('view=map&q=old&formula=cafeteria')
    );
    expect(params.toString()).toBe('view=map&q=nord&service=wifi&open_now=true');
  });
});

describe('apiQuery', () => {
  it('adds the scope and the position', () => {
    const query = apiQuery(
      { ...NO_FILTERS, payment: ['izly', 'cb'] },
      { org: 'crous', near: [48.85, 2.35], perPage: 200 }
    );
    expect(query.toString()).toBe(
      'payment=izly&payment=cb&org=crous&near=48.85%2C2.35&per_page=200'
    );
  });

  it('drops a distance order that has no position to measure from', () => {
    const filters = { ...NO_FILTERS, sort: 'distance' as const };
    expect(apiQuery(filters, { perPage: 20 }).get('sort')).toBeNull();
    expect(apiQuery(filters, { near: [48.85, 2.35], perPage: 20 }).get('sort')).toBe('distance');
  });
});

function result(fields: Partial<SiteResult>): SiteResult {
  return {
    slug: 'sciences',
    name: 'Sciences',
    org: { slug: 'crous', name: 'Crous' },
    url: 'https://example.test/crous/sciences',
    logo_url: null,
    cover_url: null,
    address_label: null,
    address_city: null,
    address_postcode: null,
    address_lat: null,
    address_lon: null,
    distance_m: null,
    formulas: [],
    payment_methods: [],
    services: [],
    wheelchair_access: null,
    status: 'closed',
    opens_at: null,
    closes_at: null,
    next_service: null,
    menu_today: [],
    ...fields,
  };
}

describe('resultStatus', () => {
  it('words each state the server reports', () => {
    expect(resultStatus(result({ status: 'open', opens_at: '11:30', closes_at: '14:00' }))).toEqual(
      { label: 'Ouvert · 11h30–14h00', tone: 'ok' }
    );
    expect(resultStatus(result({ status: 'capacity_reached' })).tone).toBe('danger');
    expect(resultStatus(result({ status: 'opens_later', opens_at: '18:30' })).label).toBe(
      'Ouvre à 18h30'
    );
    expect(resultStatus(result({ next_service: '2026-10-15' })).label).toBe(
      "Fermé aujourd'hui · Prochain service\u00a0: jeudi 15 octobre"
    );
    expect(resultStatus(result({ opens_at: '11:30', next_service: '2026-10-15' })).label).toBe(
      'Fermé · Prochain service\u00a0: jeudi 15 octobre'
    );
  });
});

describe('distanceLabel', () => {
  it('claims no more precision than the rounded position holds', () => {
    expect(distanceLabel(420)).toBe('à moins de 1\u00a0km');
    expect(distanceLabel(1460)).toBe('à 1,5\u00a0km');
  });
});

describe('revalidateOnNewPath', () => {
  const args = (from: string, to: string) =>
    ({
      currentUrl: new URL(from, 'https://mariam.test'),
      nextUrl: new URL(to, 'https://mariam.test'),
      defaultShouldRevalidate: true,
    }) as Parameters<typeof revalidateOnNewPath>[0];

  it('leaves the loaders alone when only the query changes', () => {
    expect(revalidateOnNewPath(args('/crous?q=nord', '/crous?q=nord&pmr=true'))).toBe(false);
    expect(revalidateOnNewPath(args('/crous', '/crous/mail'))).toBe(true);
  });
});
