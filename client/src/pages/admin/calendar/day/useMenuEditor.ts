import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSiteRef } from '@/contexts/SiteContext';
import { menusApi } from '@/lib/api/menus';
import type { Menu, MenuDish } from '@/lib/api/menus';
import { menuItems } from '@/lib/menu-tree';
import { notify } from '@/lib/toast';

export interface UseMenuEditorOptions {
  date: string;
  menu: Menu | null;
}

/** An item as the editor holds it; its id is negative until the menu is saved. */
export interface EditorItem {
  id: number;
  category_id: number;
  dish_id: number;
  dish: MenuDish;
  is_out_of_stock: boolean;
}

/** By category id, in order of preference. */
export type SubstitutionMap = Record<number, MenuDish[]>;

interface Draft {
  items: EditorItem[];
  chefNote: string;
  substitutions: SubstitutionMap;
}

interface EditorState {
  draft: Draft;
  saved: Draft;
  /** Null until the day has a menu. */
  status: 'draft' | 'published' | null;
}

export interface UseMenuEditorReturn {
  items: EditorItem[];
  chefNote: string;
  substitutions: SubstitutionMap;
  isDirty: boolean;
  isSaving: boolean;
  isPublishing: boolean;
  saveError: string | null;
  menuStatus: 'draft' | 'published' | null;
  updateItem(localId: number, patch: Partial<Pick<EditorItem, 'dish' | 'is_out_of_stock'>>): void;
  /** Does nothing when the category already has the dish. */
  addItem(categoryId: number, dish: MenuDish): void;
  removeItem(localId: number): void;
  setChefNote(note: string): void;
  updateSubstitutions(categoryId: number, dishes: MenuDish[]): void;
  /** Rejects once the user has been told. */
  save(options?: { silent?: boolean }): Promise<void>;
  /** True once the menu is published; a failure has been told to the user. */
  publishMenu(): Promise<boolean>;
  unpublishMenu(): Promise<void>;
  reset(): void;
}

let tempIdCounter = -1;

export function editorItems(menu: Menu | null): EditorItem[] {
  return (menu ? menuItems(menu) : []).map(({ id, category_id, dish, is_out_of_stock }) => ({
    id,
    category_id,
    dish_id: dish.id,
    dish,
    is_out_of_stock,
  }));
}

function stateOf(menu: Menu | null): EditorState {
  const loaded: Draft = {
    items: editorItems(menu),
    chefNote: menu?.chef_note ?? '',
    substitutions: Object.fromEntries(
      Object.entries(menu?.substitutions ?? {}).map(([id, entries]) => [
        id,
        entries.map((entry) => entry.dish),
      ])
    ),
  };
  return { draft: loaded, saved: loaded, status: menu?.status ?? null };
}

function dishIds(dishes: MenuDish[] = []): string {
  return dishes.map((dish) => dish.id).join();
}

/** What a save would send: two drafts that share it are the same menu. */
function signature({ items, chefNote, substitutions }: Draft): string {
  return JSON.stringify([
    chefNote,
    items.map((item) => [item.id, item.category_id, item.dish_id, item.is_out_of_stock]),
    Object.entries(substitutions).flatMap(([id, dishes]) =>
      dishes.length > 0 ? [[id, dishIds(dishes)]] : []
    ),
  ]);
}

function hasChanges({ draft, saved }: EditorState): boolean {
  return draft !== saved && signature(draft) !== signature(saved);
}

/** The items on screen once `sent` came back as `saved`: what changed meanwhile stays. */
function rebaseItems(current: EditorItem[], sent: EditorItem[], saved: EditorItem[]): EditorItem[] {
  if (current === sent) return saved;
  const known = new Set(sent.map((item) => item.id));
  const created = saved.filter((item) => !known.has(item.id));
  const savedIds = new Map<number, number>();
  for (const item of sent.filter(({ id }) => id < 0)) {
    const index = created.findIndex(
      (each) => each.category_id === item.category_id && each.dish_id === item.dish_id
    );
    if (index >= 0) savedIds.set(item.id, created.splice(index, 1)[0].id);
  }
  return current.map((item) => ({ ...item, id: savedIds.get(item.id) ?? item.id }));
}

/** The changes of `draft` since `base`, made again on `loaded`, which others may have written. */
function rebaseDraft({ draft, saved: base }: EditorState, loaded: Draft): Draft {
  const before = new Map(base.items.map((item) => [item.id, item]));
  const mine = new Map(draft.items.map((item) => [item.id, item]));
  const kept = loaded.items.flatMap((item) => {
    const was = before.get(item.id);
    const is = mine.get(item.id);
    if (!was) return [item];
    if (!is) return [];
    const unchanged = is.is_out_of_stock === was.is_out_of_stock;
    return [unchanged ? item : { ...item, is_out_of_stock: is.is_out_of_stock }];
  });
  const added = draft.items.filter(
    ({ id, category_id, dish_id }) =>
      id < 0 && !kept.some((item) => item.category_id === category_id && item.dish_id === dish_id)
  );
  const changedSubstitutions = Object.entries(draft.substitutions).filter(
    ([id, dishes]) => dishIds(dishes) !== dishIds(base.substitutions[Number(id)])
  );
  return {
    items: [...kept, ...added],
    chefNote: draft.chefNote === base.chefNote ? loaded.chefNote : draft.chefNote,
    substitutions: { ...loaded.substitutions, ...Object.fromEntries(changedSubstitutions) },
  };
}

export function useMenuEditor({ date, menu }: UseMenuEditorOptions): UseMenuEditorReturn {
  const site = useSiteRef();
  const queryClient = useQueryClient();
  const [state, setState] = useState(() => stateOf(menu));
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Ahead of the render: a save that waited for another one starts from its answer.
  const latest = useRef(state);
  const update = useCallback((change: (now: EditorState) => Partial<EditorState>) => {
    latest.current = { ...latest.current, ...change(latest.current) };
    setState(latest.current);
  }, []);
  const edit = useCallback(
    (change: (draft: Draft) => Partial<Draft>) =>
      update(({ draft }) => ({ draft: { ...draft, ...change(draft) } })),
    [update]
  );

  const reloadWeeks = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: ['calendar-week'] }),
    [queryClient]
  );

  useEffect(() => {
    const loaded = stateOf(menu);
    const now = latest.current;
    const deleted = loaded.status === null && now.status !== null;
    if (hasChanges(now) && !deleted) {
      update(() => ({ ...loaded, draft: rebaseDraft(now, loaded.saved) }));
      return;
    }
    update(() => loaded);
    setSaveError(null);
  }, [menu, update]);

  const updateItem = useCallback(
    (localId: number, patch: Partial<Pick<EditorItem, 'dish' | 'is_out_of_stock'>>) =>
      edit(({ items }) => ({
        items: items.map((item) => (item.id === localId ? { ...item, ...patch } : item)),
      })),
    [edit]
  );

  const addItem = useCallback(
    (categoryId: number, dish: MenuDish) =>
      edit(({ items }) => {
        if (items.some((it) => it.category_id === categoryId && it.dish_id === dish.id)) return {};
        const item: EditorItem = {
          id: tempIdCounter--,
          category_id: categoryId,
          dish_id: dish.id,
          dish,
          is_out_of_stock: false,
        };
        return { items: [...items, item] };
      }),
    [edit]
  );

  const removeItem = useCallback(
    (localId: number) =>
      edit(({ items }) => ({ items: items.filter((item) => item.id !== localId) })),
    [edit]
  );

  const setChefNote = useCallback((note: string) => edit(() => ({ chefNote: note })), [edit]);

  const updateSubstitutions = useCallback(
    (categoryId: number, dishes: MenuDish[]) =>
      edit(({ substitutions }) => ({ substitutions: { ...substitutions, [categoryId]: dishes } })),
    [edit]
  );

  const save = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!hasChanges(latest.current)) return;
      const { draft: sent, saved } = latest.current;
      setIsSaving(true);
      setSaveError(null);
      try {
        const answer = await menusApi.put(
          site,
          date,
          sent.items.map(({ id, category_id, dish_id, is_out_of_stock }) => ({
            ...(id > 0 && { id }),
            category_id,
            dish_id,
            is_out_of_stock,
          })),
          sent.chefNote || null
        );
        for (const [key, dishes] of Object.entries(sent.substitutions)) {
          const categoryId = Number(key);
          if (dishIds(dishes) === dishIds(saved.substitutions[categoryId])) continue;
          await menusApi.setSubstitutes(
            site,
            date,
            categoryId,
            dishes.map((dish) => dish.id)
          );
        }
        const items = editorItems(answer);
        const chefNote = answer.chef_note ?? '';
        update(({ draft }) => ({
          draft: {
            ...draft,
            items: rebaseItems(draft.items, sent.items, items),
            chefNote: draft.chefNote === sent.chefNote ? chefNote : draft.chefNote,
          },
          saved: { items, chefNote, substitutions: sent.substitutions },
          status: answer.status,
        }));
        reloadWeeks();
        if (!silent) notify.success('Menu sauvegardé');
      } catch (err) {
        setSaveError('Erreur lors de la sauvegarde.');
        notify.error('Erreur lors de la sauvegarde');
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [site, date, update, reloadWeeks]
  );

  const publishMenu = useCallback(async () => {
    const { draft, status } = latest.current;
    if (status === null || draft.items.length === 0) return false;
    setIsPublishing(true);
    setSaveError(null);
    try {
      await menusApi.publish(site, date);
      update(() => ({ status: 'published' }));
      reloadWeeks();
      notify.success('Menu publié');
      return true;
    } catch {
      setSaveError('Erreur lors de la publication.');
      notify.error('Erreur lors de la publication');
      return false;
    } finally {
      setIsPublishing(false);
    }
  }, [site, date, update, reloadWeeks]);

  const unpublishMenu = useCallback(async () => {
    if (latest.current.status === null) return;
    setIsPublishing(true);
    setSaveError(null);
    try {
      await menusApi.unpublish(site, date);
      update(() => ({ status: 'draft' }));
      reloadWeeks();
      notify.success('Menu dépublié');
    } catch {
      setSaveError('Erreur lors du retrait de publication.');
      notify.error('Erreur lors du retrait de publication');
    } finally {
      setIsPublishing(false);
    }
  }, [site, date, update, reloadWeeks]);

  const reset = useCallback(() => {
    update(({ saved }) => ({ draft: saved }));
    setSaveError(null);
  }, [update]);

  const isDirty = useMemo(() => hasChanges(state), [state]);

  return {
    ...state.draft,
    isDirty,
    isSaving,
    isPublishing,
    saveError,
    menuStatus: state.status,
    updateItem,
    addItem,
    removeItem,
    setChefNote,
    updateSubstitutions,
    save,
    publishMenu,
    unpublishMenu,
    reset,
  };
}
