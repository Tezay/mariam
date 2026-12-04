import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { SidebarNavItem } from '@/components/layout/Sidebar';

vi.mock('@/components/layout/Topbar', () => ({ Topbar: () => null }));
vi.mock('@/components/layout/PlaceSwitcher', () => ({ PlaceSwitcher: () => null }));

const { DashboardShell } = await import('@/components/layout/DashboardShell');

const BASE = '/admin/crous/nord';
const ITEMS: SidebarNavItem[] = [
  { to: `${BASE}/calendar`, label: 'Calendrier', icon: null, section: 'Menus' },
  { to: `${BASE}/news`, label: 'Actualités', icon: null, section: 'Étudiants' },
  {
    to: 'https://mariam.app/crous/nord',
    label: 'Voir la page étudiante',
    icon: null,
    section: 'Étudiants',
    moreOnly: true,
    external: true,
  },
  {
    to: `${BASE}/settings`,
    label: 'Réglages',
    icon: null,
    section: 'Administration',
    footer: true,
  },
];

describe('the « Plus » sheet', () => {
  it('lists, under their groups, what the bottom bar leaves out, then help and account', async () => {
    render(
      <MemoryRouter initialEntries={[`${BASE}/calendar`]}>
        <DashboardShell
          navItems={ITEMS}
          homePath={BASE}
          bottomNavPaths={[`${BASE}/calendar`]}
          pageTitles={[]}
          fallbackTitle="Mariam"
          accountPath="/admin/account"
        />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: 'Plus' }));

    const sheet = screen.getByRole('navigation', { name: 'Plus' });
    expect(sheet.textContent).toMatch(
      /^Étudiants.*Actualités.*Voir la page étudiante.*Administration.*Réglages.*Aide.*Mon compte$/
    );
    expect(
      within(sheet)
        .getByRole('link', { name: /Voir la page étudiante/ })
        .getAttribute('target')
    ).toBe('_blank');
  });
});
