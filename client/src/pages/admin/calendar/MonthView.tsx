import { useMemo, useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import type { News } from '@/lib/api/news';
import type { MenuCategory } from '@/lib/api/categories';
import { editorItems, type EditorItem } from '@/pages/admin/calendar/day/useMenuEditor';
import { addDays, longDate, monthBounds, monthGrid, parisToday } from '@/lib/date-utils';
import { leafCategories } from '@/features/catalog/categories';
import { cn } from '@/lib/utils';
import { getCategoryColor } from '@/lib/category-colors';
import { generateEventPalette } from '@/lib/color-utils';
import type { CalendarData } from './useCalendarData';
import type { DesktopView } from './CalendarToolbar';
import { CLOSURE_HATCH_STYLE } from './closure/closureStyle';
import { useClosureDrag } from './closure/useClosureDrag';
import { ClosureEditor, type ClosureTarget } from './closure/ClosureEditor';
import { MenuCopyPopover } from './selection/MenuCopyPopover';

const FR_DAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function groupItemsByCategory(
  items: EditorItem[],
  categories: MenuCategory[]
): Array<{ category: MenuCategory; items: EditorItem[] }> {
  return leafCategories(categories)
    .map((category) => ({
      category,
      items: items.filter((item) => item.category_id === category.id),
    }))
    .filter((group) => group.items.length > 0);
}

function CompactCategoryBox({ category, items }: { category: MenuCategory; items: EditorItem[] }) {
  const color = getCategoryColor(category.color_key, category.order);
  return (
    <div
      className="mb-0.5 rounded-xl px-1.5 pb-1.5 pt-1 last:mb-0"
      style={{ backgroundColor: color.bg, borderBottom: `3px solid ${color.border}` }}
    >
      <p
        className="mb-0.5 truncate text-center text-[0.5rem] font-bold uppercase tracking-wide"
        style={{ color: color.label + 'CC' }}
      >
        {category.label}
      </p>
      {items.map((item, i) => (
        <p
          key={i}
          className="truncate text-[0.5625rem] leading-tight"
          style={{ color: color.label }}
        >
          {item.dish.name}
        </p>
      ))}
    </div>
  );
}

interface MonthViewProps {
  year: number;
  month: number;
  data: CalendarData;
  canEdit: boolean;
  serviceDays: number[];
  categories: MenuCategory[];
  onNavigate: (view: DesktopView, date: string) => void;
  onReload: () => void;
  onEditEvent?: (event: News) => void;
}

export function MonthView({
  year,
  month,
  data,
  canEdit,
  serviceDays,
  categories,
  onNavigate,
  onReload,
  onEditEvent,
}: MonthViewProps) {
  const today = parisToday();

  const [editing, setEditing] = useState<ClosureTarget | null>(null);
  const [pendingRange, setPendingRange] = useState<{ start: string; end: string } | null>(null);

  const drag = useClosureDrag({
    data,
    canEdit,
    onDay: (date) => onNavigate('day', date),
    onClosure: (closure) => setEditing({ closure }),
    onRange: (start, end) => setPendingRange({ start, end }),
    onReload,
  });

  const rangeItems = useMemo<EditorItem[]>(() => {
    if (!pendingRange) return [];
    const items: EditorItem[] = [];
    let c = pendingRange.start;
    while (c <= pendingRange.end) {
      const menu = data[c]?.menu;
      items.push(...editorItems(menu ?? null));
      c = addDays(c, 1);
    }
    return items;
  }, [pendingRange, data]);

  const [firstDay, lastDay] = monthBounds(year, month);

  const serviceColIndices = new Set(serviceDays);

  return (
    <div className="flex-1 overflow-auto">
      <div className="min-w-[500px]">
        <div className="grid grid-cols-7 border-l border-t border-border">
          {FR_DAYS_SHORT.map((d, i) => (
            <div
              key={d}
              className={cn(
                'border-b border-r border-border py-2 text-center text-xs font-semibold uppercase tracking-wide',
                serviceColIndices.has(i)
                  ? 'text-muted-foreground'
                  : 'bg-muted/20 text-muted-foreground/30'
              )}
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 border-l border-border">
          {monthGrid(year, month).map((date, idx) => {
            const colIdx = idx % 7;
            const isServiceDay = serviceColIndices.has(colIdx);
            const isCurrentMonth = date >= firstDay && date <= lastDay;
            const isToday = date === today;
            const dayNum = parseInt(date.split('-')[2], 10);
            const dayData = data[date];
            const closure = dayData?.closure ?? null;
            const isClosureDay = !!closure && isCurrentMonth;

            const nextDate = addDays(date, 1);
            const nextHasClosure = isClosureDay && !!data[nextDate]?.closure && colIdx < 6;

            const menu = dayData?.menu ?? null;
            const groups =
              menu && categories.length > 0
                ? groupItemsByCategory(editorItems(menu), categories)
                : [];

            const dragStyle = drag.shade(date);

            const isBoundary =
              isClosureDay &&
              canEdit &&
              (date === closure!.start_date || date === closure!.end_date);
            const cursorClass = isBoundary
              ? 'cursor-col-resize'
              : isClosureDay && canEdit
                ? 'cursor-pointer'
                : isClosureDay
                  ? ''
                  : isCurrentMonth && isServiceDay
                    ? 'cursor-pointer'
                    : '';

            return (
              <div
                key={date}
                className={cn(
                  'relative flex min-h-[120px] select-none flex-col border-b p-1 transition-colors',
                  nextHasClosure ? 'border-r border-r-transparent' : 'border-r border-border',
                  !isCurrentMonth && 'bg-muted/20',
                  !isServiceDay && isCurrentMonth && !isClosureDay && 'bg-muted/10',
                  dragStyle,
                  cursorClass
                )}
                style={isClosureDay && !dragStyle ? CLOSURE_HATCH_STYLE : undefined}
                onMouseDown={() => isCurrentMonth && drag.press(date)}
                onMouseEnter={() => drag.hover(date)}
              >
                <div className="mb-1 flex items-center justify-end">
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold',
                      isToday && !isClosureDay
                        ? 'bg-primary text-white'
                        : isCurrentMonth
                          ? 'text-foreground'
                          : 'text-muted-foreground/40',
                      !isServiceDay && isCurrentMonth && 'opacity-40',
                      isClosureDay && 'bg-card/80 text-foreground'
                    )}
                  >
                    {dayNum}
                  </span>
                </div>

                {isClosureDay && closure!.start_date === date && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-start justify-end p-1">
                    <span className="max-w-full truncate rounded bg-card/80 px-1 text-[0.5625rem] font-semibold text-muted-foreground">
                      {closure!.reason ?? 'Fermé'}
                    </span>
                  </div>
                )}

                {!isClosureDay &&
                  (dayData?.events ?? []).map((event) => {
                    const evPalette = generateEventPalette(event.color || '#3498DB');
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={() => onEditEvent?.(event)}
                        className="mb-0.5 w-full px-0.5 text-left"
                      >
                        <p
                          className="truncate rounded border px-1 py-0.5 text-[0.5625rem] font-semibold"
                          style={{
                            backgroundColor: evPalette.bg,
                            borderColor: evPalette.border,
                            color: evPalette.text,
                          }}
                        >
                          {event.title}
                        </p>
                      </button>
                    );
                  })}

                {!isClosureDay && isServiceDay && groups.length > 0 && (
                  <div
                    className={cn('mt-0.5 flex-1 overflow-y-auto', !isCurrentMonth && 'opacity-60')}
                  >
                    {groups.map(({ category, items }) => (
                      <CompactCategoryBox key={category.id} category={category} items={items} />
                    ))}
                  </div>
                )}

                {!isClosureDay && isServiceDay && isCurrentMonth && canEdit && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate('day', date);
                    }}
                    className="mt-auto flex w-full items-center justify-center gap-0.5 py-0.5 text-[0.5625rem] text-muted-foreground opacity-0 transition-colors hover:text-primary hover:opacity-100"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    {menu ? 'Ajouter' : 'Créer'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ClosureEditor
        open={editing !== null}
        closure={editing?.closure}
        prefillStart={editing?.start}
        prefillEnd={editing?.end}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onReload();
        }}
      />

      {pendingRange && canEdit && (
        <div className="sticky bottom-0 z-20 flex items-center gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur-sm">
          <span className="flex-1 text-xs text-muted-foreground">
            {longDate(pendingRange.start, { weekday: false })} →{' '}
            {longDate(pendingRange.end, { weekday: false })}
          </span>
          <MenuCopyPopover
            direction="export"
            sourceItems={rangeItems}
            onDone={() => {
              setPendingRange(null);
              onReload();
            }}
            align="end"
          >
            <button
              type="button"
              disabled={rangeItems.length === 0}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              <Copy className="h-3.5 w-3.5" />
              Dupliquer
            </button>
          </MenuCopyPopover>
          <button
            type="button"
            onClick={() => {
              setEditing(pendingRange);
              setPendingRange(null);
            }}
            className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
          >
            Créer fermeture
          </button>
          <button
            type="button"
            onClick={() => setPendingRange(null)}
            aria-label="Annuler la sélection"
            className="px-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
