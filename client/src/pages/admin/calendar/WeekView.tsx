import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  BookOpen,
  CheckSquare,
  Copy,
  Eye,
  EyeOff,
  FileUp,
  Package,
  PackageX,
  Plus,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragStartEvent, DragEndEvent } from '@dnd-kit/core';
import { useSiteRef, useSitePage } from '@/contexts/SiteContext';
import { menusApi } from '@/lib/api/menus';
import { getApiErrorMessage } from '@/lib/api/errors';
import { dishesApi } from '@/lib/api/dishes';
import type { Dish } from '@/lib/api/dishes';
import type { MenuCategory } from '@/lib/api/categories';
import type { News } from '@/lib/api/news';
import { categoryOptions } from '@/features/catalog/categories';
import { getCategoryColor } from '@/lib/category-colors';
import { addDays, longDate, parisToday, weekdayOf } from '@/lib/date-utils';
import { notify } from '@/lib/toast';
import { cn } from '@/lib/utils';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from '@/components/ui/context-menu';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { CalendarData } from './useCalendarData';
import type { EditorItem, UseMenuEditorReturn } from './day/useMenuEditor';
import { WeekDayColumn } from './week/WeekDayColumn';
import { WeekMenuItemBoxGhost } from './week/WeekMenuItemBoxGhost';
import { useRubberBand } from '@/hooks/useRubberBand';
import { useSelection } from './selection/useSelection';
import { SelectionToolbar } from './selection/SelectionToolbar';
import { MenuCopyPopover } from './selection/MenuCopyPopover';

/** What a dish box carries while it is dragged. */
interface DragData {
  date: string;
  item: EditorItem;
  color: ReturnType<typeof getCategoryColor>;
}

interface WeekViewProps {
  weekStart: string;
  data: CalendarData;
  canEdit: boolean;
  serviceDays: number[];
  categories: MenuCategory[];
  onReload: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onEditEvent?: (event: News) => void;
  onStartOnboarding?: (date: string) => void;
}

export function WeekView({
  weekStart,
  data,
  canEdit,
  serviceDays,
  categories,
  onReload,
  onDirtyChange,
  onEditEvent,
  onStartOnboarding,
}: WeekViewProps) {
  const site = useSiteRef();
  const today = parisToday();
  const navigate = useNavigate();
  const sitePage = useSitePage();
  const selection = useSelection();

  // Once the Radix context menu has closed and given focus back: a dialog opened
  // before that leaves aria-hidden and pointer-events stuck.
  const runAfterMenuClose = (fn: () => void) => requestAnimationFrame(fn);

  const hadSelectionRef = useRef(false);
  const { toggleSelectionMode } = selection;
  useEffect(() => {
    if (selection.selectedItemCount > 0) hadSelectionRef.current = true;
    if (selection.selectionMode && selection.selectedItemCount === 0 && hadSelectionRef.current) {
      hadSelectionRef.current = false;
      toggleSelectionMode();
    }
  }, [selection.selectedItemCount, selection.selectionMode, toggleSelectionMode]);

  const editors = useRef<Record<string, () => UseMenuEditorReturn>>({});
  const registerEditor = useCallback((date: string, editor: () => UseMenuEditorReturn) => {
    editors.current[date] = editor;
  }, []);
  const editorOf = useCallback((date: string) => editors.current[date]?.(), []);
  const itemsOf = useCallback((date: string) => editorOf(date)?.items ?? [], [editorOf]);

  const [dirtyDates, setDirtyDates] = useState<Set<string>>(new Set());
  const [isSavingAll, setIsSavingAll] = useState(false);

  const [activeDragItem, setActiveDragItem] = useState<{
    item: EditorItem;
    color: ReturnType<typeof getCategoryColor>;
  } | null>(null);
  const [multiDragItems, setMultiDragItems] = useState<EditorItem[]>([]);

  // Alt (Option) turns a move into a copy.
  const altHeldRef = useRef(false);
  const [isCopyMode, setIsCopyMode] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      altHeldRef.current = e.altKey;
      setIsCopyMode(e.altKey);
    };
    window.addEventListener('keydown', onKey, { passive: true });
    window.addEventListener('keyup', onKey, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, []);
  const setSelectedStock = useCallback(
    (isOutOfStock: boolean) => {
      for (const { date, itemId } of selection.selection) {
        editorOf(date)?.updateItem(itemId, { is_out_of_stock: isOutOfStock });
      }
      selection.clearSelection();
    },
    [selection, editorOf]
  );
  const handleBulkMarkOos = () => setSelectedStock(true);
  const handleBulkMarkInStock = () => setSelectedStock(false);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } })
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const dragged = event.active.data.current as DragData | undefined;
      if (!dragged) return;
      setActiveDragItem({ item: dragged.item, color: dragged.color });

      const selectedIds = new Set(
        selection.selection.filter((e) => e.date === dragged.date).map((e) => e.itemId)
      );
      setMultiDragItems(
        selectedIds.has(dragged.item.id) && selectedIds.size > 1
          ? itemsOf(dragged.date).filter((item) => selectedIds.has(item.id))
          : []
      );
    },
    [selection.selection, itemsOf]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragItem(null);
      setMultiDragItems([]);

      const source = event.active.data.current as DragData | undefined;
      const target = event.over?.data.current as { date?: string } | undefined;
      if (!source || !target?.date || source.date === target.date) return;

      for (const item of multiDragItems.length > 0 ? multiDragItems : [source.item]) {
        editorOf(target.date)?.addItem(item.category_id, item.dish);
        if (!altHeldRef.current) editorOf(source.date)?.removeItem(item.id);
      }
      selection.clearSelection();
    },
    [multiDragItems, selection, editorOf]
  );

  const handleDragCancel = useCallback(() => {
    setActiveDragItem(null);
    setMultiDragItems([]);
  }, []);

  const anyDirty = dirtyDates.size > 0;

  useEffect(() => {
    onDirtyChange?.(anyDirty);
    return () => onDirtyChange?.(false);
  }, [anyDirty, onDirtyChange]);

  const handleColumnDirtyChange = useCallback((date: string, dirty: boolean) => {
    setDirtyDates((prev) => {
      const next = new Set(prev);
      if (dirty) next.add(date);
      else next.delete(date);
      return next;
    });
  }, []);

  const handleSaveAll = async () => {
    setIsSavingAll(true);
    // Each editor tells the user of its own failure, and keeps its changes.
    await Promise.allSettled([...dirtyDates].map((date) => editorOf(date)?.save()));
    setIsSavingAll(false);
  };

  const handleResetAll = () => dirtyDates.forEach((date) => editorOf(date)?.reset());

  type ContextTarget =
    | { type: 'day'; date: string; hasMenu: boolean; menuStatus?: 'draft' | 'published' | null }
    | {
        type: 'item';
        date: string;
        itemId: number;
        isOos: boolean;
        dishId?: number;
      };

  const [contextTarget, setContextTarget] = useState<ContextTarget | null>(null);
  const [contextImportDate, setContextImportDate] = useState<string | null>(null);
  const [contextDupeItems, setContextDupeItems] = useState<EditorItem[] | null>(null);
  const [dupeAnchor, setDupeAnchor] = useState<{ x: number; y: number } | null>(null);
  const [deleteMenuTarget, setDeleteMenuTarget] = useState<{ date: string } | null>(null);

  const handleDeleteMenu = useCallback(async () => {
    if (!deleteMenuTarget) return;
    try {
      await menusApi.remove(site, deleteMenuTarget.date);
      onReload();
    } catch (error) {
      notify.error(getApiErrorMessage(error, 'Impossible de supprimer le menu.'));
    }
  }, [site, deleteMenuTarget, onReload]);
  const [pendingAddDish, setPendingAddDish] = useState<{
    date: string;
    categoryId: number;
  } | null>(null);
  const [addDishCatalog, setAddDishCatalog] = useState<Dish[]>([]);
  const [addDishLoading, setAddDishLoading] = useState(false);

  const columnsContainerRef = useRef<HTMLDivElement>(null);
  const lasso = useRubberBand({
    containerRef: columnsContainerRef,
    itemSelector: '[data-menu-item-id]',
    enabled: canEdit && !activeDragItem,
    mouseOnly: true,
    onSelect: (elements) => {
      const entries = elements.flatMap((element) => {
        const itemId = Number(element.dataset.menuItemId);
        const date = element.dataset.menuItemDate ?? '';
        return itemId && date ? [{ itemId, date }] : [];
      });
      if (entries.length > 0) selection.selectMultiple(entries);
    },
  });

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // A modal opening on the gesture can swallow the pointerup
      lasso.reset();

      if (!canEdit) return;
      setDupeAnchor({ x: e.clientX, y: e.clientY });
      const target = e.target as HTMLElement;
      const itemEl = target.closest('[data-menu-item-id]') as HTMLElement | null;
      if (itemEl) {
        const itemId = Number(itemEl.dataset.menuItemId);
        const itemDate = itemEl.dataset.menuItemDate ?? '';
        const item = itemsOf(itemDate).find((i) => i.id === itemId);
        setContextTarget({
          type: 'item',
          date: itemDate,
          itemId,
          isOos: item?.is_out_of_stock ?? false,
          dishId: item?.dish_id,
        });
        return;
      }
      const dayEl = target.closest('[data-day-date]') as HTMLElement | null;
      if (dayEl) {
        const date = dayEl.dataset.dayDate ?? '';
        const dayData = data[date];
        setContextTarget({
          type: 'day',
          date,
          hasMenu: Boolean(dayData?.menu),
          menuStatus: dayData?.menu?.status ?? null,
        });
        return;
      }
      setContextTarget(null);
    },
    [canEdit, data, itemsOf, lasso]
  );

  const handleContextTogglePublish = useCallback(async () => {
    if (contextTarget?.type !== 'day' || !contextTarget.hasMenu) return;
    try {
      if (contextTarget.menuStatus === 'published')
        await menusApi.unpublish(site, contextTarget.date);
      else await menusApi.publish(site, contextTarget.date);
      onReload();
    } catch (error) {
      notify.error(getApiErrorMessage(error, 'Impossible de changer la publication du menu.'));
    }
  }, [site, contextTarget, onReload]);

  const handleContextToggleOos = () => {
    if (contextTarget?.type !== 'item') return;
    editorOf(contextTarget.date)?.updateItem(contextTarget.itemId, {
      is_out_of_stock: !contextTarget.isOos,
    });
  };

  const handleContextDeleteItem = () => {
    if (contextTarget?.type !== 'item') return;
    editorOf(contextTarget.date)?.removeItem(contextTarget.itemId);
  };

  const handleBulkRemove = () => {
    for (const { date, itemId } of selection.selection) editorOf(date)?.removeItem(itemId);
    selection.clearSelection();
  };

  const openAddDish = useCallback(
    (categoryId: number) => {
      if (contextTarget?.type !== 'day') return;
      const { date } = contextTarget;
      setAddDishCatalog([]);
      setAddDishLoading(true);
      dishesApi
        .listAll(site, { category_ids: String(categoryId), sort: 'name' })
        .then((dishes) => setAddDishCatalog(dishes))
        .catch(() => {})
        .finally(() => setAddDishLoading(false));
      setPendingAddDish({ date, categoryId });
    },
    [site, contextTarget]
  );

  const allDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const visibleDays = allDays.filter((date) => serviceDays.includes(weekdayOf(date)));

  const selectedItems = selection.selection.flatMap(
    ({ date, itemId }) => itemsOf(date).find((item) => item.id === itemId) ?? []
  );

  const isBulkContext =
    contextTarget?.type === 'item' &&
    selection.selectedItemCount > 1 &&
    selection.isItemSelected(contextTarget.itemId, contextTarget.date);

  const contextItem =
    contextTarget?.type === 'item'
      ? itemsOf(contextTarget.date).find((item) => item.id === contextTarget.itemId)
      : undefined;

  // Publishing and importing write the saved menu, then read it again: over
  // unsaved changes, they would drop them.
  const contextDirty = contextTarget !== null && dirtyDates.has(contextTarget.date);

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex flex-1 flex-col overflow-hidden">
        {canEdit && (
          <div
            className={cn(
              'flex shrink-0 items-center gap-2 border-b border-border px-4 py-1.5 transition-colors',
              selection.selectionMode && selection.selectedItemCount > 0
                ? 'bg-primary/5'
                : 'bg-card'
            )}
          >
            {selection.selectionMode && selection.selectedItemCount > 0 ? (
              <SelectionToolbar
                selection={selection}
                selectedItems={selectedItems}
                onMarkOos={handleBulkMarkOos}
                onMarkInStock={handleBulkMarkInStock}
                onRemove={handleBulkRemove}
                onClearAndReload={() => {
                  selection.clearSelection();
                  onReload();
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={selection.toggleSelectionMode}
                  className={cn(
                    'flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
                    selection.selectionMode
                      ? 'bg-primary text-white'
                      : 'text-muted-foreground hover:bg-muted'
                  )}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  Mode sélection
                </button>
                <div className="flex-1" />
                {anyDirty && (
                  <>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {dirtyDates.size === 1
                        ? '1 jour modifié'
                        : `${dirtyDates.size} jours modifiés`}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetAll}
                      disabled={isSavingAll}
                      className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span className="sr-only sm:not-sr-only">Annuler</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAll}
                      disabled={isSavingAll}
                      className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSavingAll ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}

        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              ref={columnsContainerRef}
              className="relative flex flex-1 select-none overflow-auto border-t border-border pb-24 sidebar:pb-0"
              {...lasso.handlers}
              onContextMenu={handleContextMenu}
            >
              {lasso.rect && (
                <div
                  className="pointer-events-none absolute z-30 rounded border border-primary bg-primary/10"
                  style={{
                    left: Math.min(lasso.rect.x1, lasso.rect.x2),
                    top: Math.min(lasso.rect.y1, lasso.rect.y2),
                    width: Math.abs(lasso.rect.x2 - lasso.rect.x1),
                    height: Math.abs(lasso.rect.y2 - lasso.rect.y1),
                  }}
                />
              )}
              {visibleDays.map((date) => (
                <WeekDayColumn
                  key={date}
                  date={date}
                  isToday={date === today}
                  dayData={data[date]}
                  canEdit={canEdit}
                  categories={categories}
                  selection={selection}
                  onStartOnboarding={(d) => onStartOnboarding?.(d)}
                  onReload={onReload}
                  onDirtyChange={handleColumnDirtyChange}
                  onRegister={registerEditor}
                  onEditEvent={onEditEvent}
                />
              ))}
              {visibleDays.length === 0 && (
                <div className="flex flex-1 items-center justify-center p-8">
                  <p className="text-sm text-muted-foreground">Aucun jour de service configuré.</p>
                </div>
              )}
            </div>
          </ContextMenuTrigger>

          <ContextMenuContent className="w-52">
            {contextTarget?.type === 'day' && (
              <>
                <ContextMenuSub>
                  <ContextMenuSubTrigger className="gap-2">
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter un plat dans…
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-w-64">
                    {categoryOptions(categories).map((option) => (
                      <ContextMenuItem
                        key={option.id}
                        onClick={() => runAfterMenuClose(() => openAddDish(option.id))}
                      >
                        {option.label}
                      </ContextMenuItem>
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                {contextTarget.hasMenu && (
                  <ContextMenuItem
                    className="gap-2"
                    disabled={contextDirty}
                    onClick={handleContextTogglePublish}
                  >
                    {contextTarget.menuStatus === 'published' ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Passer en brouillon
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Publier
                      </>
                    )}
                  </ContextMenuItem>
                )}
                <ContextMenuSeparator />
                <ContextMenuItem
                  className="gap-2"
                  disabled={contextDirty}
                  onClick={() => runAfterMenuClose(() => setContextImportDate(contextTarget.date))}
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Importer depuis…
                </ContextMenuItem>
                <ContextMenuItem
                  className="gap-2"
                  disabled={itemsOf(contextTarget.date).length === 0}
                  onClick={() =>
                    runAfterMenuClose(() => setContextDupeItems(itemsOf(contextTarget.date)))
                  }
                >
                  <Copy className="h-3.5 w-3.5" />
                  Dupliquer vers…
                </ContextMenuItem>
                {contextTarget.hasMenu && (
                  <>
                    <ContextMenuSeparator />
                    <ContextMenuItem
                      className="gap-2 text-destructive focus:text-destructive"
                      onClick={() =>
                        runAfterMenuClose(() => setDeleteMenuTarget({ date: contextTarget.date }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer ce menu
                    </ContextMenuItem>
                  </>
                )}
              </>
            )}
            {contextTarget?.type === 'item' &&
              (isBulkContext ? (
                <>
                  <ContextMenuItem className="gap-2" onClick={handleBulkMarkOos}>
                    <PackageX className="h-3.5 w-3.5" />
                    Marquer tout épuisé
                  </ContextMenuItem>
                  <ContextMenuItem className="gap-2" onClick={handleBulkMarkInStock}>
                    <Package className="h-3.5 w-3.5" />
                    Tout remettre en stock
                  </ContextMenuItem>
                  <ContextMenuItem
                    className="gap-2"
                    onClick={() => runAfterMenuClose(() => setContextDupeItems(selectedItems))}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Dupliquer
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className="gap-2 text-destructive focus:text-destructive"
                    onClick={handleBulkRemove}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Tout retirer du menu ({selection.selectedItemCount})
                  </ContextMenuItem>
                </>
              ) : (
                <>
                  <ContextMenuItem className="gap-2" onClick={handleContextToggleOos}>
                    <PackageX className="h-3.5 w-3.5" />
                    {contextTarget.isOos ? 'Remettre en stock' : 'Marquer épuisé'}
                  </ContextMenuItem>
                  <ContextMenuItem
                    className="gap-2"
                    onClick={() =>
                      runAfterMenuClose(() => setContextDupeItems(contextItem ? [contextItem] : []))
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Dupliquer
                  </ContextMenuItem>
                  {contextTarget.dishId && (
                    <ContextMenuItem
                      className="gap-2"
                      onClick={() =>
                        runAfterMenuClose(() =>
                          navigate(sitePage(`/catalogue/${contextTarget.dishId}`))
                        )
                      }
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Voir dans le catalogue
                    </ContextMenuItem>
                  )}
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className="gap-2 text-destructive focus:text-destructive"
                    onClick={handleContextDeleteItem}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Retirer du menu
                  </ContextMenuItem>
                </>
              ))}
          </ContextMenuContent>
        </ContextMenu>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDragItem && (
          <div className={cn('relative', isCopyMode && 'cursor-copy')}>
            <WeekMenuItemBoxGhost item={activeDragItem.item} color={activeDragItem.color} />
            {multiDragItems.length > 1 && (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-white shadow-sm">
                {multiDragItems.length}
              </span>
            )}
            {isCopyMode && (
              <span className="absolute -left-2 -top-2 flex items-center gap-0.5 rounded-full bg-emerald-500 py-0.5 pl-1 pr-1.5 text-[0.625rem] font-bold text-white shadow-sm">
                <Plus className="h-2.5 w-2.5" />
                Copie
              </span>
            )}
          </div>
        )}
      </DragOverlay>

      {pendingAddDish && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setPendingAddDish(null);
          }}
        >
          <DialogContent className="overflow-hidden p-0 sm:max-w-sm">
            <DialogHeader className="px-4 pb-2 pt-4">
              <DialogTitle className="text-sm">Ajouter un plat</DialogTitle>
            </DialogHeader>
            <Command>
              <CommandInput placeholder="Rechercher…" autoFocus />
              <CommandList className="max-h-60">
                {addDishLoading ? (
                  <CommandEmpty>Chargement…</CommandEmpty>
                ) : (
                  <CommandEmpty>Aucun plat dans cette catégorie.</CommandEmpty>
                )}
                {!addDishLoading && addDishCatalog.length > 0 && (
                  <CommandGroup>
                    {addDishCatalog.map((dish) => (
                      <CommandItem
                        key={dish.id}
                        value={dish.name}
                        onSelect={() => {
                          editorOf(pendingAddDish.date)?.addItem(pendingAddDish.categoryId, dish);
                          setPendingAddDish(null);
                        }}
                      >
                        {dish.name}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </DialogContent>
        </Dialog>
      )}

      <MenuCopyPopover
        direction="import"
        open={contextImportDate !== null}
        onOpenChange={(o) => {
          if (!o) setContextImportDate(null);
        }}
        anchorPoint={dupeAnchor}
        targetDate={contextImportDate ?? undefined}
        onDone={() => {
          setContextImportDate(null);
          onReload();
        }}
      />

      <AlertDialog
        open={deleteMenuTarget !== null}
        onOpenChange={(o) => {
          if (!o) setDeleteMenuTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce menu ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le menu du {deleteMenuTarget && longDate(deleteMenuTarget.date)} et tous ses plats
              seront définitivement supprimés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteMenu}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MenuCopyPopover
        direction="export"
        open={contextDupeItems !== null}
        onOpenChange={(o) => {
          if (!o) setContextDupeItems(null);
        }}
        anchorPoint={dupeAnchor}
        sourceItems={contextDupeItems ?? []}
        onDone={() => {
          setContextDupeItems(null);
          onReload();
        }}
      />
    </DndContext>
  );
}
