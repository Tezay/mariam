import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SidebarProvider } from '@/contexts/SidebarContext';
import type { SidebarNavItem } from '@/components/layout/Sidebar';

vi.mock('@/components/layout/PlaceSwitcher', () => ({ PlaceSwitcher: () => null }));

const { Sidebar } = await import('@/components/layout/Sidebar');

const BASE = '/admin/crous/nord';
const ITEMS: SidebarNavItem[] = [
  { to: `${BASE}/calendar`, label: 'Calendrier', icon: null },
  { to: `${BASE}/service`, label: 'Service', icon: null },
  { to: 'https://mariam.app/crous/nord', label: 'Page étudiante', icon: null, moreOnly: true },
];

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SidebarProvider>
        <Sidebar navItems={ITEMS} homePath={BASE} />
      </SidebarProvider>
    </MemoryRouter>
  );
}

describe('the sidebar', () => {
  it('sets apart the current page alone', () => {
    renderAt(`${BASE}/calendar?date=2026-12-03`);

    const calendar = screen.getByRole('link', { name: 'Calendrier' });
    const service = screen.getByRole('link', { name: 'Service' });
    expect(calendar.className).toContain('font-semibold');
    expect(service.className).not.toContain('font-semibold');
    expect(calendar.className).not.toContain('=>');
  });

  it('leaves to the phone what is listed only there', () => {
    renderAt(`${BASE}/calendar`);

    expect(screen.queryByRole('link', { name: 'Page étudiante' })).toBeNull();
  });
});
