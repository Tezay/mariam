import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ItemCard } from '@/pages/public/menu/ItemCard';
import { getCategoryColor } from '@/lib/category-colors';

const color = getCategoryColor(null, 0);

function card(image_url: string | null) {
  const dish = {
    id: 1,
    name: 'Blanquette de veau',
    image_url,
    tags: [],
    certifications: [],
    crowd_favourite: null,
  };
  render(<ItemCard item={{ dish }} categoryColor={color} isHighlighted onTap={() => {}} />);
  return screen.getByRole('button', { name: 'Blanquette de veau' });
}

it('holds the photo of a dish inside its coloured box', () => {
  const box = card('https://photos.test/blanquette.jpg');

  expect(box.style.borderBottom).toContain('4px solid');
  expect(box.querySelector('img')?.getAttribute('src')).toBe('https://photos.test/blanquette.jpg');
});

it('leaves no room for a photo a dish does not have', () => {
  expect(card(null).querySelector('img')).toBeNull();
});
