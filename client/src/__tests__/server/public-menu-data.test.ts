import { describe, it, expect } from 'vitest';
import { publicMenuData } from '@/pages/public/public-menu-data';
import type { Menu } from '@/lib/api/menus';
import type { Closure } from '@/lib/api/closures';
import type { News } from '@/lib/api/news';

const TODAY = '2026-10-15';

function menu(date: string): Menu {
  return { date, chef_note: null, categories: [], substitutions: {} };
}

function event(id: number, date: string): News {
  return {
    id,
    title: `Événement ${id}`,
    summary: null,
    description: null,
    color: null,
    date,
    pinned: false,
    published_at: null,
    images: [],
  };
}

function closure(id: number, start_date: string, end_date: string): Closure {
  return { id, start_date, end_date, reason: null, description: null };
}

describe('publicMenuData', () => {
  it('gives today, tomorrow and the day a visitor chose, today when none', () => {
    const page = { menus: [menu('2026-10-16'), menu('2026-10-20')], news: [], closures: [] };

    const data = publicMenuData(page, TODAY, '2026-10-20');

    expect(data.today).toEqual({ date: '2026-10-15', menu: null });
    expect(data.tomorrow.date).toBe('2026-10-16');
    expect(data.tomorrow.menu).not.toBeNull();
    expect(data.day.date).toBe('2026-10-20');
    expect(data.day.menu).not.toBeNull();
    expect(publicMenuData(page, TODAY).day).toEqual(data.today);
  });

  it('has no menu for a day the site is closed, though one was published', () => {
    const menus = [menu('2026-10-15'), menu('2026-10-16')];
    const closures = [closure(3, '2026-10-16', '2026-10-18')];

    const data = publicMenuData({ menus, news: [], closures }, TODAY, '2026-10-16');

    expect(data.today.menu).not.toBeNull();
    expect(data.tomorrow.menu).toBeNull();
    expect(data.day.menu).toBeNull();
  });

  it('sets apart the item of the day and the closure under way', () => {
    const data = publicMenuData(
      {
        menus: [],
        news: [event(2, '2026-10-20'), event(1, '2026-10-15')],
        closures: [closure(3, '2026-10-14', '2026-10-15'), closure(4, '2026-10-19', '2026-10-19')],
      },
      TODAY
    );

    expect(data.todayEvent?.id).toBe(1);
    expect(data.upcomingEvents.map((e) => e.date)).toEqual(['2026-10-20']);
    expect(data.activeClosure?.id).toBe(3);
    expect(data.upcomingClosures.map((c) => c.id)).toEqual([4]);
  });
});
