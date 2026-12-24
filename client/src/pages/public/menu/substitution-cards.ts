import type { CategorySubstitutionData, DisplayCategory, MenuItemData } from '../menu-types';

export function substitutionCards(
  category: DisplayCategory,
  substitutions?: Record<string, CategorySubstitutionData[]>
): MenuItemData[] {
  const items = category.items ?? [];
  if (!items.some((i) => i.is_out_of_stock)) return [];
  return (substitutions?.[category.id] ?? []).map((s) => ({
    dish: s.dish,
    is_out_of_stock: false,
  }));
}
