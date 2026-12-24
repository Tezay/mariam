import { useState, useEffect, useCallback } from 'react';
import { isAxiosError } from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { useSiteRef } from '@/contexts/SiteContext';
import { categoriesApi, type MenuCategory } from '@/lib/api/categories';
import { getApiErrorMessage, getErrorType, getProblemCode } from '@/lib/api/errors';
import { InlineError } from '@/components/InlineError';
import { notify } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
import { Plus, Star, ChevronRight } from 'lucide-react';
import { DndContext, closestCenter } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CategoryRow, SortableCatList, CategoryPatch } from './CategoryComponents';
import { Skeleton } from '@/components/ui/skeleton';

/** The dishes the server counted when it refused to leave them without a category. */
function dishCount(error: unknown): number | null {
  if (!isAxiosError(error) || getProblemCode(error) !== 'category_has_dishes') return null;
  const count = (error.response?.data as Record<string, unknown> | undefined)?.dish_count;
  return typeof count === 'number' ? count : null;
}

export function CategoriesTab() {
  const site = useSiteRef();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const queryClient = useQueryClient();
  const [deletingCategoryId, setDeletingCategoryId] = useState<number | null>(null);
  const [stranded, setStranded] = useState<{ parent: MenuCategory; dishes: number } | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      setCategories(await categoriesApi.list(site));
      setLoadError(null);
    } catch (error) {
      setLoadError(error);
    } finally {
      setCatLoading(false);
    }
  }, [site]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const refresh = async () => {
    void queryClient.invalidateQueries({ queryKey: ['catalogue-meta'] });
    void queryClient.invalidateQueries({ queryKey: ['site-categories'] });
    await loadCategories();
  };

  const handleCategoryUpdate = async (id: number, data: CategoryPatch) => {
    try {
      await categoriesApi.update(site, id, data);
      await refresh();
      return true;
    } catch (error) {
      notify.error(getApiErrorMessage(error, "La catégorie n'a pas pu être modifiée."));
      return false;
    }
  };

  const confirmCategoryDelete = async () => {
    if (!deletingCategoryId) return;
    try {
      await categoriesApi.remove(site, deletingCategoryId);
      await refresh();
    } catch (error) {
      const attached = dishCount(error);
      if (attached) {
        notify.error(
          `${attached} plat${attached > 1 ? 's sont rattachés' : ' est rattaché'} à cette catégorie`,
          'Déplacez-les vers une autre catégorie avant de la supprimer.'
        );
      } else {
        notify.error(getApiErrorMessage(error, "La catégorie n'a pas pu être supprimée."));
      }
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const saveOrder = async (reordered: MenuCategory[]) => {
    try {
      await categoriesApi.order(
        site,
        reordered.map((c) => c.id)
      );
      notify.success('Ordre mis à jour');
    } catch (error) {
      notify.error(getApiErrorMessage(error, "L'ordre n'a pas pu être enregistré."));
    }
    await refresh();
  };

  const handleAddCategory = async () => {
    try {
      await categoriesApi.create(site, { label: 'Nouvelle catégorie', order: categories.length });
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error, "La catégorie n'a pas pu être créée."));
    }
  };

  const handleAddSubcategory = async (parentId: number, moveDishes = false) => {
    const parent = categories.find((c) => c.id === parentId);
    try {
      await categoriesApi.create(site, {
        label: 'Nouvelle sous-catégorie',
        order: parent?.subcategories?.length ?? 0,
        parent_id: parentId,
        move_dishes: moveDishes || undefined,
      });
      setStranded(null);
      await refresh();
    } catch (error) {
      const dishes = dishCount(error);
      if (dishes && parent) setStranded({ parent, dishes });
      else notify.error(getApiErrorMessage(error, "La sous-catégorie n'a pas pu être créée."));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Catégories de menu</CardTitle>
        <CardDescription>
          Les modifications sont enregistrées immédiatement. L'étoile{' '}
          <Star className="inline h-3 w-3 text-amber-500" /> indique les catégories principales pour
          l'affichage du menu public.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {catLoading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : loadError ? (
          <InlineError type={getErrorType(loadError)} onRetry={loadCategories} />
        ) : (
          <div className="space-y-3">
            <DndContext
              collisionDetection={closestCenter}
              onDragEnd={(event: DragEndEvent) => {
                const { active, over } = event;
                if (!over || active.id === over.id) return;
                const topLevel = categories.filter((c) => c.parent_id === null);
                const fromIdx = topLevel.findIndex((c) => c.id === active.id);
                const toIdx = topLevel.findIndex((c) => c.id === over.id);
                if (fromIdx === -1 || toIdx === -1) return;
                const reordered = arrayMove(topLevel, fromIdx, toIdx);
                setCategories((prev) => {
                  const rest = prev.filter((c) => c.parent_id !== null);
                  return [...reordered, ...rest];
                });
                void saveOrder(reordered);
              }}
            >
              <SortableContext
                items={categories.filter((c) => c.parent_id === null).map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {categories
                  .filter((c) => c.parent_id === null)
                  .map((cat) => (
                    <div key={cat.id} className="space-y-2">
                      <CategoryRow
                        category={cat}
                        onUpdate={handleCategoryUpdate}
                        onDelete={setDeletingCategoryId}
                      />
                      {cat.subcategories && cat.subcategories.length > 0 && (
                        <div className="mt-1">
                          <SortableCatList
                            items={cat.subcategories}
                            onUpdate={handleCategoryUpdate}
                            onDelete={setDeletingCategoryId}
                            onReorderDone={saveOrder}
                            indent
                          />
                          <button
                            onClick={() => handleAddSubcategory(cat.id)}
                            className="ml-8 flex items-center gap-1.5 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Ajouter une sous-catégorie à « {cat.label} »
                          </button>
                        </div>
                      )}
                      {(!cat.subcategories || cat.subcategories.length === 0) &&
                        cat.is_protected && (
                          <button
                            onClick={() => handleAddSubcategory(cat.id)}
                            className="ml-8 mt-1 flex items-center gap-1.5 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                            <Plus className="h-3.5 w-3.5" />
                            Ajouter une sous-catégorie
                          </button>
                        )}
                    </div>
                  ))}
              </SortableContext>
            </DndContext>

            <Button variant="outline" onClick={handleAddCategory} className="mt-4 gap-2">
              <Plus className="h-4 w-4" />
              Ajouter une catégorie principale
            </Button>
          </div>
        )}

        <AlertDialog
          open={deletingCategoryId !== null}
          onOpenChange={(open) => {
            if (!open) setDeletingCategoryId(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer cette catégorie ?</AlertDialogTitle>
              <AlertDialogDescription>
                Ses sous-catégories seront également supprimées. La suppression est refusée tant que
                des plats du catalogue y sont rattachés ; dans les menus, les plats déjà déplacés
                passent dans leur nouvelle catégorie.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingCategoryId(null)}>
                Annuler
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmCategoryDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog open={stranded !== null} onOpenChange={(open) => !open && setStranded(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Déplacer les plats existants ?</AlertDialogTitle>
              <AlertDialogDescription>
                « {stranded?.parent.label} » porte {stranded?.dishes} plat
                {(stranded?.dishes ?? 0) > 1 ? 's' : ''}. Une catégorie qui contient des
                sous-catégories n'en porte aucun : {(stranded?.dishes ?? 0) > 1 ? 'ils' : 'il'}{' '}
                {(stranded?.dishes ?? 0) > 1 ? 'seront déplacés' : 'sera déplacé'} vers la nouvelle
                sous-catégorie.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setStranded(null)}>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => stranded && handleAddSubcategory(stranded.parent.id, true)}
              >
                Déplacer et créer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
