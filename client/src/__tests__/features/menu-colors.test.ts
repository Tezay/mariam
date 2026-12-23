import { describe, expect, it } from 'vitest';
import { COLOR_KEY_MAP, getCategoryColor } from '@/lib/category-colors';
import { menuColors } from '@/pages/public/menu/menu-colors';
import type { DisplayCategory } from '@/pages/public/menu-types';

const item = {
  dish: {
    id: 1,
    name: 'Plat',
    image_url: null,
    tags: [],
    certifications: [],
    crowd_favourite: null,
  },
};

function category(id: number, fields: Partial<DisplayCategory> = {}): DisplayCategory {
  return { id, label: `C${id}`, is_highlighted: false, order: id, items: [item], ...fields };
}

describe('menuColors', () => {
  it('gives a category its own colour, else the next of the palette in display order', () => {
    const colors = menuColors([
      category(1, { items: [] }),
      category(2, {
        is_highlighted: true,
        color_key: 'indigo',
        items: [],
        subcategories: [category(3), category(4)],
      }),
      category(5),
      category(6, { color_key: 'clay' }),
    ]);

    expect(colors.has(1)).toBe(false);
    expect(colors.get(2)).toBe(COLOR_KEY_MAP.indigo);
    expect([colors.get(3), colors.get(4), colors.get(5)]).toEqual(
      [0, 1, 2].map((index) => getCategoryColor(null, index))
    );
    expect(colors.get(6)).toBe(COLOR_KEY_MAP.clay);
  });
});
