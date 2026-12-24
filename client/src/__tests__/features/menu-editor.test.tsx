import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { SiteProvider } from '@/contexts/SiteContext';
import type { Menu, MenuDish } from '@/lib/api/menus';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  put: vi.fn(),
  publish: vi.fn(),
  unpublish: vi.fn(),
  setSubstitutes: vi.fn(),
}));
vi.mock('@/lib/api/menus', () => ({ menusApi: api }));
vi.mock('@/lib/api/sites', () => ({
  sitesApi: { getOwn: vi.fn(async () => ({ service_days: [0, 1, 2, 3, 4] })) },
}));
vi.mock('@/lib/api/closures', () => ({ closuresApi: { list: vi.fn(async () => []) } }));
vi.mock('@/lib/api/news', () => ({
  newsApi: { list: vi.fn(async () => ({ items: [] })) },
  isDated: () => true,
}));
vi.mock('@/lib/toast', () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const { useMenuEditor } = await import('@/pages/admin/calendar/day/useMenuEditor');
const { useCalendarData } = await import('@/pages/admin/calendar/useCalendarData');
const { useMenuCopy } = await import('@/pages/admin/calendar/selection/useMenuCopy');

const DAY = '2026-12-02';
const dish = (id: number) => ({ id, name: `Plat ${id}` }) as MenuDish;

function menu(items: [id: number, dishId: number][], extra: Partial<Menu> = {}): Menu {
  return {
    date: DAY,
    status: 'draft',
    chef_note: null,
    substitutions: {},
    categories: [
      {
        id: 1,
        label: 'Plats',
        order: 0,
        is_highlighted: true,
        color_key: null,
        items: items.map(([id, dishId], order) => ({
          id,
          category_id: 1,
          dish: dish(dishId),
          order,
          is_out_of_stock: false,
          out_of_stock_at: null,
        })),
      },
    ],
    ...extra,
  } as unknown as Menu;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>
    <SiteProvider site={{ org: 'crous', site: 'nord' }}>{children}</SiteProvider>
  </QueryClientProvider>
);

function openEditor(initial: Menu | null) {
  return renderHook(({ menu }) => useMenuEditor({ date: DAY, menu }), {
    wrapper,
    initialProps: { menu: initial },
  });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.clearAllMocks();
});

describe('the menu editor', () => {
  it('keeps a dish added while a save is under way', async () => {
    const answer = deferred<Menu>();
    api.put.mockReturnValue(answer.promise);
    const { result } = openEditor(null);
    act(() => result.current.addItem(1, dish(10)));

    let saving!: Promise<void>;
    act(() => void (saving = result.current.save()));
    act(() => result.current.addItem(1, dish(20)));
    await act(async () => {
      answer.resolve(menu([[7, 10]]));
      await saving;
    });

    expect(result.current.items.map((item) => item.dish_id)).toEqual([10, 20]);
    expect(result.current.items[0].id).toBe(7);
    expect(result.current.isDirty).toBe(true);
  });

  it('keeps what was changed between its save and the week read again', async () => {
    api.put.mockResolvedValue(menu([[7, 10]]));
    const { result, rerender } = openEditor(null);
    act(() => result.current.addItem(1, dish(10)));
    await act(() => result.current.save());
    act(() => result.current.addItem(1, dish(20)));

    rerender({ menu: menu([[7, 10]]) });

    expect(result.current.items.map((item) => item.dish_id)).toEqual([10, 20]);
  });

  it('keeps unsaved changes, and takes what a colleague changed meanwhile', () => {
    const { result, rerender } = openEditor(
      menu([
        [7, 10],
        [8, 20],
      ])
    );
    act(() => result.current.addItem(1, dish(30)));
    act(() => result.current.removeItem(8));

    const theirs = menu([
      [7, 10],
      [8, 20],
      [9, 40],
    ]);
    theirs.categories[0].items![0].is_out_of_stock = true;
    rerender({ menu: theirs });

    expect(result.current.items.map((item) => item.dish_id)).toEqual([10, 40, 30]);
    expect(result.current.items[0].is_out_of_stock).toBe(true);
    expect(result.current.isDirty).toBe(true);
  });

  it('drops the unsaved changes of a menu once it is deleted', () => {
    const { result, rerender } = openEditor(menu([[7, 10]]));
    act(() => result.current.addItem(1, dish(30)));

    rerender({ menu: null });

    expect(result.current.items).toEqual([]);
  });

  it('says whether the menu was published', async () => {
    const { result } = openEditor(menu([[7, 10]]));
    api.publish.mockRejectedValueOnce(new Error('offline'));

    await act(async () => expect(await result.current.publishMenu()).toBe(false));
    await act(async () => expect(await result.current.publishMenu()).toBe(true));

    expect(result.current.menuStatus).toBe('published');
  });

  it('leaves the week stale once a menu is unpublished, so coming back reads it again', async () => {
    const week = ['calendar-week', 'crous', 'nord', '2026-11-30'];
    client.setQueryData(week, {});
    const { result } = openEditor(menu([[7, 10]], { status: 'published' }));

    await act(() => result.current.unpublishMenu());

    expect(client.getQueryState(week)?.isInvalidated).toBe(true);
  });
});

describe('the week the calendar reads', () => {
  it('leaves a day as it was when an earlier one gets its menu', async () => {
    const thursday = menu([[7, 10]], { date: '2026-12-03' });
    api.list.mockResolvedValueOnce([thursday]);
    const { result } = renderHook(() => useCalendarData('2026-11-30', '2026-12-06'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const before = result.current.data['2026-12-03'].menu;
    expect(before).not.toBeNull();

    api.list.mockResolvedValueOnce([
      menu([[8, 20]], { date: '2026-12-01' }),
      structuredClone(thursday),
    ]);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data['2026-12-01'].menu).not.toBeNull());

    expect(result.current.data['2026-12-03'].menu).toBe(before);
  });
});

describe('copying dishes to another day', () => {
  function openCopy(items: [number, number][]) {
    const source = openEditor(menu(items)).result.current.items;
    return renderHook(
      () => useMenuCopy({ direction: 'export', sourceItems: source, onDone: vi.fn() }),
      { wrapper }
    );
  }

  it('skips a dish the day already has in that category', async () => {
    api.get.mockResolvedValue(menu([[3, 10]]));
    const { result } = openCopy([
      [7, 10],
      [8, 20],
    ]);
    act(() => result.current.setDates(new Set(['2026-12-04'])));

    await act(() => result.current.run());

    const items = api.put.mock.calls[0][2];
    expect(items.map((item: { dish_id: number }) => item.dish_id)).toEqual([10, 20]);
  });

  it('writes nothing without a dish to copy', async () => {
    const { result } = openCopy([]);
    act(() => result.current.setDates(new Set(['2026-12-04'])));

    await act(() => result.current.run());

    expect(api.put).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Aucun plat à copier.');
  });
});
