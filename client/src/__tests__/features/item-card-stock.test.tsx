import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ItemCard } from '@/pages/public/menu/ItemCard';
import { getCategoryColor } from '@/lib/category-colors';

const dish = {
  id: 1,
  name: 'Poulet rôti',
  image_url: null,
  tags: [],
  certifications: [],
  crowd_favourite: null,
};

function card(outOfStockAt: string | null) {
  render(
    <ItemCard
      item={{ id: 1, dish, is_out_of_stock: true, out_of_stock_at: outOfStockAt }}
      categoryColor={getCategoryColor(null, 0)}
      isHighlighted={false}
      onTap={() => {}}
    />
  );
}

describe('a dish that ran out', () => {
  it('says since when, in Paris time', () => {
    card('2026-12-02T11:40:00Z');

    expect(screen.getByText('Épuisé depuis 12:40')).toBeDefined();
  });

  it('says it ran out when the time is unknown', () => {
    card(null);

    expect(screen.getByText('Épuisé')).toBeDefined();
  });
});
