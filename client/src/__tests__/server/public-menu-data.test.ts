import { describe, it, expect } from 'vitest';
import { publicMenuData } from '@/pages/public/public-menu-data';
import type { Menu } from '@/lib/api/menus';
import type { Closure } from '@/lib/api/closures';
import type { News } from '@/lib/api/news';
import type { Site } from '@/lib/api/sites';

// Thursday 15 October 2026, 23:30 in Paris: still Thursday there, already
// Friday in UTC.
const NOW = new Date('2026-10-15T21:30:00Z');

const site = {
  slug: 'alpha',
  name: 'Alpha',
  tagline: null,
  description: null,
  logo_url: null,
  cover_url: null,
  address_label: null,
  email: null,
  phone: null,
  address_lat: null,
  address_lon: null,
  service_capacity: null,
  payment_methods: null,
  wheelchair_access: null,
  photos: [],
  address_city: null,
  address_postcode: null,
  access_info: null,
  quality_commitments: null,
  formulas: [],
  services: [],
  links: [],
  service_days: [0, 1, 2, 3, 4],
  service_hours: {},
  vote_enabled: true,
  vote_icon_preset: 'thumbs',
  dietary_tags: [],
  certifications: [],
  menu_window: { from: '2026-09-15', to: '2026-10-22' },
} satisfies Site;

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
  it('takes today and tomorrow from the Paris date of the instant', () => {
    const data = publicMenuData({ site, menus: [menu('2026-10-16')], news: [], closures: [] }, NOW);

    expect(data.today).toMatchObject({ date: '2026-10-15', day_name: 'Jeudi', menu: null });
    expect(data.tomorrow).toMatchObject({ date: '2026-10-16', day_name: 'Vendredi' });
    expect(data.tomorrow?.menu?.date).toBe('2026-10-16');
  });

  it('builds the day a visitor chose, today when none', () => {
    const page = { site, menus: [menu('2026-10-20')], news: [], closures: [] };

    expect(publicMenuData(page, NOW, '2026-10-20').day).toMatchObject({
      date: '2026-10-20',
      day_name: 'Mardi',
      menu: { date: '2026-10-20' },
    });
    expect(publicMenuData(page, NOW).day).toMatchObject({ date: '2026-10-15', menu: null });
  });

  it('keeps the news in order and sets apart the item of the day and the closure under way', () => {
    const data = publicMenuData(
      {
        site,
        menus: [],
        news: [event(2, '2026-10-20'), event(1, '2026-10-15')],
        closures: [closure(3, '2026-10-14', '2026-10-15'), closure(4, '2026-10-19', '2026-10-19')],
      },
      NOW
    );

    expect(data.todayEvent?.id).toBe(1);
    expect(data.news.map((n) => n.id)).toEqual([2, 1]);
    expect(data.upcomingEvents.map((e) => e.date)).toEqual(['2026-10-20']);
    expect(data.activeClosure?.id).toBe(3);
    expect(data.upcomingClosures.map((c) => c.id)).toEqual([4]);
  });
});
