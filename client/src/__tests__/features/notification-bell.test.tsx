import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { Alert } from '@/lib/api/user';
import { PlaceProvider } from '@/contexts/PlaceContext';

const listAlerts = vi.fn<() => Promise<Alert[]>>();
const markAlertsSeen = vi.fn<(keys: string[]) => Promise<void>>();
vi.mock('@/lib/api/user', () => ({ userApi: { listAlerts, markAlertsSeen } }));

const { NotificationBell } = await import('@/components/layout/NotificationBell');

const site = [{ slug: 'nord', name: 'Nord' }];
const UNSEEN: Alert = {
  key: 'menu_tomorrow:2026-12-03',
  severity: 'warning',
  title: 'Menu de demain non préparé',
  body: 'Le menu du jeudi 3 décembre est encore vide.',
  sites: site,
  new: true,
};
const SEEN: Alert = {
  ...UNSEEN,
  key: 'menu_unpublished:2026-12-02',
  title: 'Menu non publié',
  new: false,
};

function Search() {
  return <p data-testid="search">{useLocation().search}</p>;
}

function renderAt(path = '/admin/crous/nord/calendar') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PlaceProvider value={{ place: { kind: 'site', org: 'crous', site: 'nord' }, role: 'admin' }}>
        <NotificationBell />
      </PlaceProvider>
      <Routes>
        <Route path="*" element={<Search />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  listAlerts.mockReset().mockResolvedValue([UNSEEN, SEEN]);
  markAlertsSeen.mockReset().mockResolvedValue();
});

describe('the bell', () => {
  it('counts only the alerts not yet seen, in red', async () => {
    renderAt();

    const bell = screen.getByRole('button', { name: 'Notifications' });
    await waitFor(() => expect(bell.textContent).toBe('1'));
    expect(screen.getByTestId('bell-count').className).toContain('bg-destructive');
  });

  it('counts every alert once all are seen, without the red', async () => {
    listAlerts.mockResolvedValue([SEEN]);
    renderAt();

    const bell = screen.getByRole('button', { name: 'Notifications' });
    await waitFor(() => expect(bell.textContent).toBe('1'));
    expect(screen.getByTestId('bell-count').className).not.toContain('bg-destructive');
  });

  it('marks what it shows as seen when it opens', async () => {
    renderAt();

    await userEvent.click(screen.getByRole('button', { name: 'Notifications' }));

    await waitFor(() => expect(markAlertsSeen).toHaveBeenCalledWith([UNSEEN.key]));
    expect(screen.getAllByLabelText('Nouveau')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Notifications' }).textContent).toBe('2');
    expect(screen.getByTestId('bell-count').className).not.toContain('bg-destructive');
  });

  it('marks the alert a notification opened, then drops it from the address', async () => {
    renderAt(`/admin/crous/nord/calendar?date=2026-12-03&alert=${encodeURIComponent(UNSEEN.key)}`);

    await waitFor(() => expect(markAlertsSeen).toHaveBeenCalledWith([UNSEEN.key]));
    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe('?date=2026-12-03'));
  });
});
