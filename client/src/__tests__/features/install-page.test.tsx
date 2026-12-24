import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { Account } from '@/lib/api/user';

let account: Partial<Account>;
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: account }) }));
const confirmed = vi.hoisted(() => ({ value: false }));
vi.mock('@/hooks/useStepUp', () => ({
  useStepUp: () => async () => false,
  useIdentityConfirmed: () => confirmed.value,
}));
vi.mock('@/lib/api/auth', () => ({
  authApi: {
    generateSessionTransfer: async () => ({ transfer_token: 'signed-token', expires_in: 300 }),
  },
}));

const { InstallPage } = await import('@/pages/admin/InstallPage');

const SUPERVISION = [{ slug: 'crous', name: 'Crous' }];

function open(path: string, organizations: Account['organizations'] = []) {
  account = { mfa_enabled: true, sites: [], organizations };
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/install" element={<InstallPage />} />
        <Route path="/org/install" element={<InstallPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('the install page', () => {
  it('installs the app its address names', () => {
    open('/org/install', SUPERVISION);

    expect(screen.getByRole('heading', { name: 'Installez Mariam – Supervision' })).toBeDefined();
  });

  it('sends an account to the app it holds a place in', () => {
    open('/org/install');

    expect(screen.getByRole('heading', { name: 'Installez Mariam – Gestion' })).toBeDefined();
  });

  it('tells a site team what the app does on its phone', () => {
    open('/admin/install');

    expect(screen.getByText('Les ruptures, depuis la salle')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Passer' })).toBeDefined();
  });

  it('keeps the token that opens the session out of what the server receives', async () => {
    confirmed.value = true;
    const user = userEvent.setup();
    open('/admin/install');

    await user.click(await screen.findByRole('button', { name: /Copier/ }));

    const link = new URL(await navigator.clipboard.readText());
    expect(link.pathname + link.search).toBe('/admin/setup');
    expect(link.hash).toBe('#signed-token');
  });
});
