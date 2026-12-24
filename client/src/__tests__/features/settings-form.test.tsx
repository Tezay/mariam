import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { SiteProvider } from '@/contexts/SiteContext';

const api = vi.hoisted(() => ({ getOwn: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/api/sites', () => ({
  sitesApi: {
    getOwn: api.getOwn,
    getCalendarSettings: async () => ({ show_public_holidays: true }),
    update: api.update,
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ refreshUser: async () => {} }) }));
vi.mock('@/features/subscription/useSubscription', () => ({
  useSiteSubscription: () => ({ data: undefined }),
}));

const { HoursSection, InfosSection, SettingsLayout } = await import('@/pages/admin/SettingsPage');

const SITE = {
  name: 'Sciences',
  formulas: [],
  address_label: null,
  address_lat: null,
  address_lon: null,
  email: 'contact@example.org',
  phone: null,
  payment_methods: ['cb'],
  service_days: [0],
  service_hours: { '0': { open: '11:30', close: '14:00' } },
  service_capacity: 400,
  dietary_tags: [],
  certifications: [],
  services: [],
  links: [],
};

function openSettings() {
  const router = createMemoryRouter(
    [
      {
        path: '/admin/crous/nord/settings',
        element: (
          <>
            <SettingsLayout />
            <Link to="/elsewhere">Ailleurs</Link>
          </>
        ),
        children: [
          { path: 'infos', element: <InfosSection /> },
          { path: 'hours', element: <HoursSection /> },
        ],
      },
      { path: '*', element: <p>Une autre page</p> },
    ],
    { initialEntries: ['/admin/crous/nord/settings/infos'] }
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SiteProvider site={{ org: 'crous', site: 'nord' }}>
        <RouterProvider router={router} />
      </SiteProvider>
    </QueryClientProvider>
  );
}

const save = () => userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

describe('the settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOwn.mockResolvedValue(SITE);
    api.update.mockImplementation(async (_site, patch) => ({ ...SITE, ...patch }));
  });

  it('send what changed, across the sections, and nothing else', async () => {
    openSettings();
    await userEvent.type(await screen.findByLabelText('Téléphone'), '0102030405');

    await userEvent.click(screen.getByRole('link', { name: /Horaires/ }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Mardi' }));
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.calls[0][1]).toEqual({
      phone: '0102030405',
      service_days: [0, 1],
      service_hours: {
        '0': { open: '11:30', close: '14:00' },
        '1': { open: '11:30', close: '14:00' },
      },
    });
  });

  it('give a day the hours the screen shows', async () => {
    const LUNCH = { open: '11:30', close: '14:00' };
    const EARLY = { open: '10:00', close: '12:00' };
    // Hours stored for a day no longer served.
    api.getOwn.mockResolvedValue({ ...SITE, service_hours: { '0': LUNCH, '1': EARLY } });
    openSettings();
    await userEvent.click(await screen.findByRole('link', { name: /Horaires/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mardi' }));
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.calls[0][1].service_hours).toEqual({ '0': LUNCH, '1': LUNCH });
  });

  it('give a day unticked by mistake its own hours back', async () => {
    api.getOwn.mockResolvedValue({
      ...SITE,
      service_days: [0, 4],
      service_hours: { ...SITE.service_hours, '4': { open: '11:00', close: '13:00' } },
    });
    openSettings();
    await userEvent.click(await screen.findByRole('link', { name: /Horaires/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Vendredi' }));
    await userEvent.click(screen.getByRole('button', { name: 'Vendredi' }));

    expect(screen.getByLabelText<HTMLInputElement>('Ouverture, vendredi').value).toBe('11:00');
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
  });

  it('ask before leaving them with something unsaved', async () => {
    openSettings();
    await userEvent.type(await screen.findByLabelText('Téléphone'), '01');

    await userEvent.click(screen.getByRole('link', { name: 'Ailleurs' }));

    expect(await screen.findByRole('alertdialog')).toBeDefined();
    expect(screen.queryByText('Une autre page')).toBeNull();
  });

  it('keep what is typed while a save travels', async () => {
    let answer = (_saved: unknown) => {};
    api.update.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    openSettings();
    await userEvent.type(await screen.findByLabelText('Téléphone'), '0102030405');
    await save();

    await userEvent.type(screen.getByLabelText(/Adresse e-mail|Email/), '.fr');
    answer({ ...SITE, phone: '0102030405' });

    await screen.findByRole('button', { name: 'Enregistrer' });
    expect(screen.getByLabelText<HTMLInputElement>(/Adresse e-mail|Email/).value).toBe(
      'contact@example.org.fr'
    );
  });

  it('show an error, not default values, when they cannot be read', async () => {
    api.getOwn.mockRejectedValueOnce(new Error('offline'));
    openSettings();

    await userEvent.click(await screen.findByRole('button', { name: /Réessayer/ }));
    expect(await screen.findByLabelText('Téléphone')).toBeDefined();
  });
});
