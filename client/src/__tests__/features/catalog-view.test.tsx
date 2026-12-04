import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SiteRef } from '@/lib/api/client';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { sites: [] } }) }));
vi.mock('@/contexts/PlaceContext', () => ({
  useOptionalPlace: () => ({ place: { kind: 'site', org: 'crous', site: 'nord' }, role: 'admin' }),
}));
vi.mock('@/lib/api/user', () => ({
  userApi: { getUiPreferences: async () => ({}), updateUiPreferences: async () => ({}) },
}));
vi.mock('@/lib/api/categories', () => ({ categoriesApi: { list: async () => [] } }));
vi.mock('@/lib/api/public', () => ({
  publicApi: {
    getTaxonomy: async () => ({ dietary_tag_categories: [], certification_categories: [] }),
  },
}));
vi.mock('@/lib/api/dishes', () => ({
  dishesApi: {
    list: async (site: SiteRef, params: { q?: string }) =>
      params.q
        ? { items: [], total_count: 0 }
        : {
            items: [
              { id: site.site.length, name: `Plat de ${site.site}`, tags: [], certifications: [] },
            ],
            total_count: 1,
          },
  },
}));

import { SiteProvider } from '@/contexts/SiteContext';
import { CatalogView } from '@/features/catalog/CatalogView';
import { stubLocalStorage } from '../session-fixtures';

beforeAll(() => {
  stubLocalStorage();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

function catalogueOf(site: string, client: QueryClient, address = '/') {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <SiteProvider site={{ org: 'crous', site }}>
          <CatalogView scope="site" />
        </SiteProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("a site's catalogue", () => {
  it("lists the new site's dishes after a change of site, not those already loaded", async () => {
    const client = new QueryClient();
    const { rerender } = render(catalogueOf('nord', client));
    expect(await screen.findByText('Plat de nord')).toBeTruthy();

    rerender(catalogueOf('sud', client));

    expect(await screen.findByText('Plat de sud')).toBeTruthy();
    expect(screen.queryByText('Plat de nord')).toBeNull();
  });

  it('creates a dish under the name a search found nothing for', async () => {
    render(catalogueOf('nord', new QueryClient(), '/?q=Gratin%20dauphinois'));

    fireEvent.click(await screen.findByRole('button', { name: 'Créer ce plat' }));

    expect(within(screen.getByRole('dialog')).getByDisplayValue('Gratin dauphinois')).toBeTruthy();
  });
});
