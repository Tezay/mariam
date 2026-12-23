import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ItemCard } from '@/pages/public/menu/ItemCard';
import { ItemDetailSheet } from '@/pages/public/menu/ItemDetailSheet';
import { getCategoryColor } from '@/lib/category-colors';

const favourite = {
  id: 1,
  name: 'Gratin',
  image_url: null,
  tags: [],
  certifications: [],
  crowd_favourite: { votes: 23, liked: 20 },
};

describe('a crowd favourite', () => {
  it('wears its badge on the card', () => {
    render(
      <ItemCard
        item={{ id: 1, dish: favourite }}
        categoryColor={getCategoryColor(null, 0)}
        isHighlighted
        onTap={() => {}}
      />
    );

    expect(screen.getByText('Coup de cœur')).toBeDefined();
  });

  it('says in its sheet how many liked it', () => {
    render(<ItemDetailSheet item={{ id: 1, dish: favourite }} open onClose={() => {}} />);

    expect(screen.getByText(/87 % des 23 étudiants qui/)).toBeDefined();
  });

  it('is not one without the figures', () => {
    render(
      <ItemCard
        item={{ id: 1, dish: { ...favourite, crowd_favourite: null } }}
        categoryColor={getCategoryColor(null, 0)}
        isHighlighted
        onTap={() => {}}
      />
    );

    expect(screen.queryByText('Coup de cœur')).toBeNull();
  });
});
