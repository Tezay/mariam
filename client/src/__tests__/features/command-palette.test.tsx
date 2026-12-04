import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SiteTodo } from '@/lib/api/sites';
import { SiteProvider } from '@/contexts/SiteContext';
import { PlaceProvider } from '@/contexts/PlaceContext';

vi.mock('@/lib/api/dishes', () => ({ dishesApi: { list: vi.fn(async () => ({ items: [] })) } }));
vi.mock('@/lib/api/news', () => ({ newsApi: { list: vi.fn(async () => ({ items: [] })) } }));
vi.mock('@/lib/api/closures', () => ({ closuresApi: { list: vi.fn(async () => []) } }));
const todo = vi.fn<() => Promise<SiteTodo>>();
vi.mock('@/lib/api/sites', () => ({ sitesApi: { todo } }));

const { GlobalSearch } = await import('@/components/layout/GlobalSearch');

beforeAll(() => {
  // cmdk measures its list; jsdom has no ResizeObserver nor scrollIntoView.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  Element.prototype.scrollIntoView = () => {};
});

function nextService(status: 'missing' | 'draft'): SiteTodo {
  return { menus_due: [], next_service: { date: '2026-12-07', status }, setup: [] };
}

function Where() {
  const { pathname, search } = useLocation();
  return <output>{`${pathname}${search}`}</output>;
}

function renderPalette(role: 'admin' | 'editor', status: 'missing' | 'draft' = 'missing') {
  todo.mockResolvedValue(nextService(status));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SiteProvider site={{ org: 'crous', site: 'nord' }}>
          <PlaceProvider value={{ place: { kind: 'site', org: 'crous', site: 'nord' }, role }}>
            <GlobalSearch />
            <Where />
          </PlaceProvider>
        </SiteProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('the command palette', () => {
  it('opens with ⌘K on the usual actions', async () => {
    renderPalette('admin');

    fireEvent.keyDown(document, { key: 'k', metaKey: true });

    expect(await screen.findByText('Préparer le prochain menu')).toBeDefined();
    expect(screen.getByText("Inviter quelqu'un")).toBeDefined();
  });

  it('composes the next service day when it has no menu', async () => {
    renderPalette('editor');
    fireEvent.keyDown(document, { key: 'k', metaKey: true });

    await userEvent.click(await screen.findByText('Préparer le prochain menu'));

    expect(screen.getByRole('status').textContent).toBe(
      '/admin/crous/nord/calendar?date=2026-12-07&compose=1'
    );
  });

  it('opens the next service day when its menu is begun', async () => {
    renderPalette('editor', 'draft');
    fireEvent.keyDown(document, { key: 'k', metaKey: true });

    await userEvent.click(await screen.findByText('Terminer le prochain menu'));

    expect(screen.getByRole('status').textContent).toBe(
      '/admin/crous/nord/calendar?date=2026-12-07'
    );
  });

  it('keeps the settings for administrators', async () => {
    renderPalette('editor');
    await userEvent.click(screen.getByRole('button', { name: /Rechercher/ }));

    await userEvent.type(screen.getByRole('combobox'), 'équipe');

    expect(screen.queryByText('Équipe')).toBeNull();
    expect(screen.queryByText("Inviter quelqu'un")).toBeNull();
  });

  it('finds a settings section by its name', async () => {
    renderPalette('admin');
    await userEvent.click(screen.getByRole('button', { name: /Rechercher/ }));

    await userEvent.type(screen.getByRole('combobox'), 'étiquettes');

    expect(await screen.findByText('Étiquettes et labels')).toBeDefined();
  });
});
