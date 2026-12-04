import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { SiteProvider } from '@/contexts/SiteContext';
import type { Menu } from '@/lib/api/menus';

vi.mock('@/lib/api/menus', () => ({
  menusApi: { publish: vi.fn(async () => undefined), unpublish: vi.fn(async () => undefined) },
}));
vi.mock('@/lib/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const { useMenuEditor } = await import('@/pages/admin/calendar/day/useMenuEditor');

describe("the menu editor and the calendar's cache", () => {
  it('leaves the week stale once a menu is unpublished, so coming back reads it again', async () => {
    const client = new QueryClient();
    client.setQueryData(['calendar-week', 'crous', 'nord', '2026-11-30'], {});
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <SiteProvider site={{ org: 'crous', site: 'nord' }}>{children}</SiteProvider>
      </QueryClientProvider>
    );
    const menu = { categories: [], chef_note: null, substitutions: {} } as unknown as Menu;
    const { result } = renderHook(() => useMenuEditor({ date: '2026-12-02', menu }), { wrapper });

    await act(() => result.current.unpublishMenu());

    expect(
      client.getQueryState(['calendar-week', 'crous', 'nord', '2026-11-30'])?.isInvalidated
    ).toBe(true);
  });
});
