import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useDraggable } from '@dnd-kit/core';
import type { EditorItem } from '@/pages/admin/calendar/day/useMenuEditor';
import type { CategoryColor } from '@/lib/category-colors';
import { cn } from '@/lib/utils';

interface WeekMenuItemBoxProps {
  item: EditorItem;
  color: CategoryColor;
  canEdit: boolean;
  selectionMode: boolean;
  isSelected: boolean;
  date: string;
  onRemove: () => void;
  onToggleSelect: () => void;
}

export function WeekMenuItemBox({
  item,
  color,
  canEdit,
  selectionMode,
  isSelected,
  date,
  onRemove,
  onToggleSelect,
}: WeekMenuItemBoxProps) {
  const name = item.dish?.name ?? '';
  const isOos = item.is_out_of_stock ?? false;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `week-drag-item-${item.id}`,
    data: { dishId: item.dish_id, categoryId: item.category_id, date, item, color },
    disabled: !canEdit || !item.id,
  });

  // A drag ends in a click, which must not select.
  const wasDragged = useRef(false);
  useEffect(() => {
    if (isDragging) wasDragged.current = true;
  }, [isDragging]);

  const { onPointerDown, ...restListeners } = listeners ?? {};

  const handleClick = () => {
    if (wasDragged.current) {
      wasDragged.current = false;
      return;
    }
    if (selectionMode) onToggleSelect();
  };

  return (
    <div
      ref={setNodeRef}
      {...restListeners}
      {...attributes}
      onPointerDown={(e) => {
        wasDragged.current = false;
        onPointerDown?.(e);
      }}
      onClick={handleClick}
      data-menu-item-id={item.id}
      data-menu-item-date={date}
      data-menu-item-category-id={item.category_id}
      className={cn(
        'group relative flex touch-none items-center gap-1.5 rounded-xl px-2 py-1.5',
        isSelected && 'ring-2 ring-inset ring-primary',
        isDragging && 'opacity-30',
        selectionMode && 'cursor-pointer',
        canEdit && !selectionMode && 'cursor-grab active:cursor-grabbing'
      )}
      style={{
        backgroundColor: color.bg,
        borderBottom: `3px solid ${color.border}`,
      }}
    >
      <p
        className={cn(
          'min-w-0 flex-1 truncate text-xs font-semibold transition-all',
          isOos && 'line-through opacity-40'
        )}
        style={{ color: color.label }}
        title={name || undefined}
      >
        {name || <span className="italic opacity-40">Plat sans nom</span>}
      </p>

      {isOos && (
        <span
          className="shrink-0 rounded-full px-1 text-[0.5625rem] font-semibold"
          style={{ backgroundColor: '#FED7AA', color: '#9A3412' }}
        >
          Épuisé
        </span>
      )}

      {canEdit && !selectionMode && (
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 rounded-lg p-0.5 opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-100"
        >
          <X className="h-3 w-3" style={{ color: color.label }} />
        </button>
      )}
    </div>
  );
}
