import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import type { Serving, ServingList } from '@/lib/api/servings';
import { getCategoryColor } from '@/lib/category-colors';
import { addDays, longDate, parisToday } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { ItemCard } from '../menu/ItemCard';
import { ItemDetailSheet } from '../menu/ItemDetailSheet';
import type { MenuItemData } from '../menu-types';

const DATES_SHOWN = 3;

function dayTitle(day: string, today: string): string {
  if (day === today) return "Aujourd'hui";
  if (day === addDays(today, 1)) return 'Demain';
  const label = longDate(day);
  return label[0].toUpperCase() + label.slice(1);
}

function groupBy(servings: Serving[], key: (serving: Serving) => string): Serving[][] {
  const groups = new Map<string, Serving[]>();
  for (const serving of servings) {
    groups.set(key(serving), [...(groups.get(key(serving)) ?? []), serving]);
  }
  return [...groups.values()];
}

function DishResult({
  servings,
  today,
  showOrg,
  onOpen,
}: {
  servings: Serving[];
  today: string;
  showOrg: boolean;
  onOpen: (item: MenuItemData) => void;
}) {
  const [all, setAll] = useState(false);
  // The sites describe the same dish apart: show a crowd favourite, else one with a photo.
  const shown =
    servings.find((serving) => serving.dish.crowd_favourite) ??
    servings.find((serving) => serving.dish.image_url) ??
    servings[0];
  const item = { dish: shown.dish };
  const dates = all ? servings : servings.slice(0, DATES_SHOWN);

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-[20px] border border-site-line bg-site-surface p-3">
      <span className="px-1 text-xs font-semibold text-site-subtle">
        {shown.category.parent && `${shown.category.parent} › `}
        {shown.category.label}
      </span>
      <ItemCard
        item={item}
        categoryColor={getCategoryColor(shown.category.color_key, 0)}
        isHighlighted
        onTap={() => onOpen(item)}
      />
      <div className="flex flex-col gap-2">
        {groupBy(dates, (serving) => serving.date).map((day) => (
          <div key={day[0].date}>
            <h3 className="px-1 text-[0.8125rem] font-bold text-site-brand">
              {dayTitle(day[0].date, today)}
            </h3>
            <ul>
              {day.map((serving) => (
                <li key={`${serving.org.slug}/${serving.site.slug}`}>
                  <Link
                    to={`/${serving.org.slug}/${serving.site.slug}?date=${serving.date}`}
                    className="flex items-center gap-2 rounded-xl px-1 py-1.5 text-sm transition-colors hover:bg-site-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {serving.site.name}
                      {showOrg && <span className="text-site-subtle"> · {serving.org.name}</span>}
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-site-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {servings.length > DATES_SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="self-start px-1 text-[0.8125rem] font-bold text-site-brand"
        >
          {all ? 'Moins de dates' : `Toutes les dates (${servings.length})`}
        </button>
      )}
    </li>
  );
}

export function DishResults({
  servings,
  showOrg,
  compact = false,
}: {
  servings: ServingList;
  showOrg: boolean;
  /** In a panel, as narrow as a phone whatever the screen. */
  compact?: boolean;
}) {
  const [opened, setOpened] = useState<MenuItemData | null>(null);
  if (servings.items.length === 0) return null;
  const today = parisToday();

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2
          className={
            compact
              ? 'text-[0.9375rem] font-bold'
              : 'text-lg font-bold lg:text-2xl lg:tracking-tight'
          }
        >
          Plats à venir
        </h2>
        <p className="text-sm text-site-subtle">
          Dans les menus publiés des 30 prochains jours
          {servings.total_count > servings.items.length && ', les plus proches'}
        </p>
      </div>
      <ul className={cn('grid items-start gap-3', !compact && 'sm:grid-cols-2 lg:grid-cols-3')}>
        {/* Each site keeps its own copy of a dish: one card per name. */}
        {groupBy(servings.items, (serving) => serving.dish.name).map((dish) => (
          <DishResult
            key={dish[0].dish.name}
            servings={dish}
            today={today}
            showOrg={showOrg}
            onOpen={setOpened}
          />
        ))}
      </ul>
      <ItemDetailSheet item={opened} open={opened !== null} onClose={() => setOpened(null)} />
    </section>
  );
}
