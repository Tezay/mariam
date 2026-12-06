import type { DisplayCategory, MenuItemData, CategorySubstitutionData } from '../menu-types';
import { StandardCategory } from './StandardCategory';
import { HighlightedCategory } from './HighlightedCategory';
import { colorOf, menuColors } from './menu-colors';

interface CategorySectionProps {
  categories: DisplayCategory[];
  onItemTap: (item: MenuItemData) => void;
  substitutions?: Record<string, CategorySubstitutionData[]>;
}

export function CategorySection({ categories, onItemTap, substitutions }: CategorySectionProps) {
  const colors = menuColors(categories);

  return (
    <div className="flex flex-col gap-6 py-4">
      {categories.map((category) => {
        const hasItems = (category.items ?? []).length > 0;
        const hasSubs = (category.subcategories ?? []).some((s) => (s.items ?? []).length > 0);
        if (!hasItems && !hasSubs) return null;

        if (category.is_highlighted || (category.subcategories?.length ?? 0) > 0) {
          return (
            <HighlightedCategory
              key={category.id}
              category={category}
              onItemTap={onItemTap}
              colors={colors}
              substitutions={substitutions}
            />
          );
        }

        return (
          <StandardCategory
            key={category.id}
            category={category}
            color={colorOf(colors, category)}
            onItemTap={onItemTap}
            substitutions={substitutions}
          />
        );
      })}
    </div>
  );
}
