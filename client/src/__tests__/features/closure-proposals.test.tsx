import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const create = vi.hoisted(() => vi.fn());
const listSchool = vi.hoisted(() => vi.fn());
const site = { org: 'crous', site: 'nord' };
vi.mock('@/contexts/SiteContext', () => ({ useSiteRef: () => site }));
vi.mock('@/lib/api/closures', () => ({ closuresApi: { create } }));
vi.mock('@/lib/api/holidays', () => ({ holidaysApi: { list: vi.fn(), listSchool } }));
vi.mock('@/lib/date-utils', async (actual) => ({
  ...(await actual<typeof import('@/lib/date-utils')>()),
  parisToday: () => '2026-10-01',
  parisYear: () => 2026,
}));

const { CalendriersTab } = await import('@/pages/admin/settings/CalendriersTab');

const period = (description: string, start_date: string, end_date: string) => ({
  description,
  start_date,
  end_date,
});

it('proposes one school year, and creates nothing twice after a failure', async () => {
  listSchool.mockResolvedValue([
    period('Vacances de printemps', '2026-04-04', '2026-04-19'),
    period('Toussaint', '2026-10-17', '2026-11-01'),
    period('Noël', '2026-12-19', '2027-01-03'),
  ]);
  create
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({});
  const state = {
    calendar: { show_public_holidays: true, show_school_vacations: true },
    updateCalendar: vi.fn(),
  } as never;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CalendriersTab state={state} />
    </QueryClientProvider>
  );

  await userEvent.click(screen.getAllByRole('button', { name: 'Charger les dates' })[1]);
  await userEvent.click(await screen.findByRole('button', { name: 'Créer 2 fermetures' }));
  await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

  await userEvent.click(await screen.findByRole('button', { name: 'Créer 1 fermeture' }));
  await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

  await waitFor(() => expect(create).toHaveBeenCalledTimes(3));
  expect(create.mock.calls.map(([, closure]) => closure.reason)).toEqual([
    'Toussaint',
    'Noël',
    'Noël',
  ]);
});
