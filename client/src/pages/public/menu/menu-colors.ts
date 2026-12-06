import { getCategoryColor, type CategoryColor } from '@/lib/category-colors';
import type { DisplayCategory } from '../menu-types';

/**
 * Each category's colour on the day's menu: its own, else the palette's next
 * one in the order the menu shows them, empty categories skipped.
 */
export function menuColors(categories: DisplayCategory[]): Map<number, CategoryColor> {
  const colors = new Map<number, CategoryColor>();
  let next = 0;
  for (const category of categories) {
    const subcategories = category.subcategories ?? [];
    const hasItems = (category.items ?? []).length > 0;
    const hasSubItems = subcategories.some((sub) => (sub.items ?? []).length > 0);
    if (!hasItems && !hasSubItems) continue;

    if (category.is_highlighted || subcategories.length > 0) {
      colors.set(category.id, getCategoryColor(category.color_key, 0));
      subcategories.forEach((sub, index) =>
        colors.set(sub.id, getCategoryColor(sub.color_key, next + index))
      );
      next += subcategories.filter((sub) => !sub.is_highlighted).length;
    } else {
      colors.set(category.id, getCategoryColor(category.color_key, next));
      next += 1;
    }
  }
  return colors;
}

export function colorOf(colors: Map<number, CategoryColor>, category: DisplayCategory) {
  return colors.get(category.id) ?? getCategoryColor(category.color_key, 0);
}
