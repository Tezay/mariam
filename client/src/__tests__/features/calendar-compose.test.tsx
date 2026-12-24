import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { SiteProvider } from '@/contexts/SiteContext';
import { PlaceProvider } from '@/contexts/PlaceContext';

vi.mock('@/pages/admin/calendar/useCalendarData', () => ({
  useCalendarData: () => ({
    data: null,
    isLoading: true,
    error: null,
    reload: () => {},
    serviceDays: [],
  }),
}));
vi.mock('@/lib/api/categories', () => ({ categoriesApi: { list: vi.fn(async () => []) } }));
vi.mock('@/lib/api/sites', () => ({
  sitesApi: { getCalendarSettings: vi.fn(async () => ({})) },
}));
vi.mock('@/pages/admin/calendar/CalendarToolbar', () => ({ CalendarToolbar: () => null }));
vi.mock('@/pages/admin/calendar/day/onboarding/MenuOnboardingWizard', () => ({
  MenuOnboardingWizard: ({ date }: { date: string }) => <p>Composer le {date}</p>,
}));

const { CalendarPage } = await import('@/pages/admin/calendar/CalendarPage');

function Where() {
  const { search } = useLocation();
  return <output>{search}</output>;
}

function renderAt(path: string, role: 'admin' | 'editor' | 'supervisor' = 'editor') {
  const page = (
    <SiteProvider site={{ org: 'crous', site: 'nord' }}>
      <PlaceProvider
        value={{ place: { kind: 'site', org: 'crous', site: 'nord' }, role: role as never }}
      >
        <CalendarPage />
        <Where />
      </PlaceProvider>
    </SiteProvider>
  );
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: '*', element: page }], { initialEntries: [path] })}
    />
  );
}

describe('the calendar address', () => {
  it('opens the creation of a menu with compose, once', async () => {
    renderAt('/admin/crous/nord/calendar?date=2026-12-07&compose=1');

    expect(await screen.findByText('Composer le 2026-12-07')).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('?date=2026-12-07');
  });

  it('opens the day alone without compose', async () => {
    renderAt('/admin/crous/nord/calendar?date=2026-12-07');

    await screen.findByRole('status');
    expect(screen.queryByText(/Composer le/)).toBeNull();
  });

  it('keeps the creation to those who write the menus', async () => {
    renderAt('/admin/crous/nord/calendar?date=2026-12-07&compose=1', 'supervisor');

    await screen.findByText('?date=2026-12-07');
    expect(screen.queryByText(/Composer le/)).toBeNull();
  });
});
