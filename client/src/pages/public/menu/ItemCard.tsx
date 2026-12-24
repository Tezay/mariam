import { Check, Heart } from 'lucide-react';
import type { MenuItemData } from '../menu-types';
import type { CategoryColor } from '@/lib/category-colors';
import { TagIcon } from '@/components/TagIcon';
import { formatParisTime } from '@/lib/date-utils';
import { tagColor } from '@/lib/tag-colors';
import { cn } from '@/lib/utils';

interface ItemCardProps {
  item: MenuItemData;
  categoryColor: CategoryColor;
  isHighlighted: boolean;
  isNew?: boolean;
  selected?: boolean;
  onTap: () => void;
}

const PILL =
  'flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase tracking-wide';

function TopBubbles({ item, isNew }: { item: MenuItemData; isNew: boolean }) {
  const since = item.out_of_stock_at;
  const favourite = !!item.dish?.crowd_favourite;
  if (!item.is_out_of_stock && !isNew && !favourite) return null;
  return (
    <span className="absolute left-3 top-0 z-30 flex -translate-y-1/2 gap-1">
      {isNew && <span className={`${PILL} bg-[#F5A524] text-[#4A2E00]`}>Nouveau</span>}
      {item.is_out_of_stock && (
        <span className={`${PILL} bg-red-500 text-white`}>
          {since ? `Épuisé depuis ${formatParisTime(new Date(since))}` : 'Épuisé'}
        </span>
      )}
      {favourite && (
        <span className={`${PILL} bg-[#F5A524] text-[#4A2E00]`}>
          <Heart aria-hidden className="h-2.5 w-2.5 fill-current" />
          Coup de cœur
        </span>
      )}
    </span>
  );
}

function BadgesBubble({
  tags,
  certs,
}: {
  tags: NonNullable<MenuItemData['dish']>['tags'];
  certs: NonNullable<MenuItemData['dish']>['certifications'];
}) {
  const hasTags = tags.length > 0;
  const hasCerts = certs.length > 0;
  if (!hasTags && !hasCerts) return null;
  return (
    <span className="absolute bottom-0 right-2 z-20 flex translate-y-1/3 items-center gap-1 rounded-full border border-gray-200 bg-white px-1 py-1.5 shadow-sm">
      {tags.slice(0, 4).map((tag) => {
        const color = tagColor(tag.color);
        return (
          <span
            key={tag.id}
            title={tag.label}
            className={`flex h-4 w-4 items-center justify-center rounded-full ${color.disc}`}
          >
            <TagIcon name={tag.icon} className={`h-2.5 w-2.5 ${color.icon}`} />
          </span>
        );
      })}
      {hasTags && hasCerts && <span className="mx-0.5 h-3 w-px shrink-0 bg-gray-200" />}
      {certs.slice(0, 3).map((cert) => (
        <img
          key={cert.id}
          src={cert.logo_url}
          alt={cert.name}
          title={cert.name}
          className="h-4 w-4 object-contain"
        />
      ))}
    </span>
  );
}

function SelectedMark() {
  return (
    <span className="absolute right-3 top-0 z-30 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#093EAA] shadow-sm motion-safe:animate-in motion-safe:zoom-in-50">
      <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  );
}

export function ItemCard({
  item,
  categoryColor,
  isHighlighted,
  isNew = false,
  selected,
  onTap,
}: ItemCardProps) {
  const isOutOfStock = item.is_out_of_stock ?? false;
  const dishName = item.dish?.name ?? '';
  const certs = item.dish?.certifications ?? [];
  const tags = item.dish?.tags ?? [];
  const dishImage = item.dish?.image_url ?? undefined;

  const box = {
    backgroundColor: categoryColor.bg,
    borderBottom: `4px solid ${categoryColor.border}`,
  };

  if (isHighlighted) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={onTap}
          aria-pressed={selected}
          className={cn(
            'flex w-full items-center gap-3 rounded-2xl text-left transition-transform active:scale-[0.98]',
            dishImage ? 'p-2 pr-4' : 'p-4'
          )}
          style={box}
        >
          {dishImage && (
            <img
              src={dishImage}
              alt=""
              className={cn(
                'h-[4.5rem] w-[4.5rem] shrink-0 rounded-xl bg-site-placeholder object-cover',
                isOutOfStock && 'grayscale'
              )}
            />
          )}
          <span
            className={cn(
              'line-clamp-2 min-w-0 flex-1 break-words text-base font-bold leading-snug lg:text-[1.0625rem]',
              isOutOfStock && 'line-through opacity-60'
            )}
            style={{ color: categoryColor.label }}
          >
            {dishName}
          </span>
          <TopBubbles item={item} isNew={isNew} />
          {selected && <SelectedMark />}
          <BadgesBubble tags={tags} certs={certs} />
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-full">
      <button
        type="button"
        onClick={onTap}
        className="flex h-full min-h-[52px] w-full items-center rounded-2xl px-3 py-3.5 text-left transition-transform active:scale-[0.97] lg:min-h-[60px] lg:px-3.5"
        style={box}
      >
        <span
          className={cn(
            'line-clamp-2 w-full break-words text-sm font-bold leading-tight lg:text-[0.9375rem]',
            isOutOfStock && 'line-through opacity-60'
          )}
          style={{ color: categoryColor.label }}
        >
          {dishName}
        </span>
        <TopBubbles item={item} isNew={isNew} />
        <BadgesBubble tags={tags} certs={certs} />
      </button>
    </div>
  );
}
