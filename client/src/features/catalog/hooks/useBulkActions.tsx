import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SiteRef } from '@/lib/api/client';
import { dishesApi, type DishBatchDeleteResult } from '@/lib/api/dishes';
import { type CertificationItem, type DietaryTag } from '@/lib/api/taxonomy';
import { type MenuCategory } from '@/lib/api/categories';
import { Button } from '@/components/ui/button';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { downloadBlob } from '@/lib/download';
import { notify } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { plural } from '@/features/analytics/format';
import { categoryPath, leafCategories, pathLabel } from '../categories';
import { CertificationPicker, TagPicker } from '../ui/LabelPicker';

const countDishes = (count: number) => `${count} ${plural(count, 'plat')}`;

/**
 * The four actions a dish selection offers, with their dialogs; none without a site.
 *
 * Held here rather than in the floating bar because the context menu triggers
 * the very same ones, and two copies of four dialogs would drift.
 */
export function useBulkActions({
  site,
  ids,
  categories,
  allTags,
  allCerts,
  onDone,
}: {
  site: SiteRef | null;
  ids: number[];
  categories: MenuCategory[];
  allTags: DietaryTag[];
  allCerts: CertificationItem[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [kept, setKept] = useState<DishBatchDeleteResult['kept'] | null>(null);
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState<number | ''>('');
  const [labelling, setLabelling] = useState(false);
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [certIds, setCertIds] = useState<string[]>([]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['catalogue'] });
    void queryClient.invalidateQueries({ queryKey: ['dish'] });
  };
  const leaves = leafCategories(categories);

  const remove = useMutation({
    mutationFn: (site: SiteRef) => dishesApi.batchDelete(site, ids),
    onSuccess: (result) => {
      refresh();
      setConfirming(false);
      if (result.kept.length > 0) {
        setKept(result.kept);
      } else {
        notify.success(
          `${countDishes(result.deleted.length)} ${plural(result.deleted.length, 'supprimé')}`
        );
        onDone();
      }
    },
    onError: () => notify.error('La suppression a échoué'),
  });

  const move = useMutation({
    mutationFn: (site: SiteRef) =>
      dishesApi.batchUpdate(site, ids, { category_id: Number(target) }),
    onSuccess: ({ updated, kept }) => {
      refresh();
      setMoving(false);
      setTarget('');
      notify.success(
        `${countDishes(updated.length)} ${plural(updated.length, 'déplacé')}`,
        kept.length > 0
          ? `${kept.length} ${plural(kept.length, 'conservé')} : un plat de même nom occupe déjà la catégorie`
          : undefined
      );
      onDone();
    },
    onError: () => notify.error('Le changement de catégorie a échoué'),
  });

  const label = useMutation({
    mutationFn: (site: SiteRef) =>
      dishesApi.batchUpdate(
        site,
        ids,
        mode === 'add'
          ? { add_tag_ids: tagIds, add_certification_ids: certIds }
          : { remove_tag_ids: tagIds, remove_certification_ids: certIds }
      ),
    onSuccess: ({ updated }) => {
      refresh();
      setLabelling(false);
      setTagIds([]);
      setCertIds([]);
      notify.success(`${countDishes(updated.length)} mis à jour`);
      onDone();
    },
    onError: () => notify.error('La mise à jour des labels a échoué'),
  });

  if (!site) return null;

  const download = async () => {
    try {
      downloadBlob(await dishesApi.exportCsv(site, { ids }), 'catalogue.csv');
    } catch {
      notify.error("L'export a échoué");
    }
  };

  const dialogs = (
    <>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {countDishes(ids.length)} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les plats déjà servis dans un menu sont conservés. Cette action est définitive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                remove.mutate(site);
              }}
              disabled={remove.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={kept !== null}
        onOpenChange={(open) => {
          if (!open) {
            setKept(null);
            onDone();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suppression partielle</DialogTitle>
            <DialogDescription>
              {kept?.length} plat{(kept?.length ?? 0) > 1 ? 's ont' : ' a'} été conservé
              {(kept?.length ?? 0) > 1 ? 's' : ''} :{' '}
              {(kept?.length ?? 0) > 1 ? 'ils figurent' : 'il figure'} encore dans des menus.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
            {kept?.map((dish) => (
              <li key={dish.id} className="flex items-center justify-between gap-3">
                <span className="truncate text-foreground">{dish.name}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {dish.usage_count} service{(dish.usage_count ?? 0) > 1 ? 's' : ''}
                </span>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              onClick={() => {
                setKept(null);
                onDone();
              }}
            >
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={moving} onOpenChange={setMoving}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Changer de catégorie</DialogTitle>
            <DialogDescription>
              {ids.length > 1
                ? `Les ${ids.length} plats sélectionnés rejoindront`
                : 'Le plat sélectionné rejoindra'}{' '}
              la catégorie choisie.
            </DialogDescription>
          </DialogHeader>
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value ? Number(event.target.value) : '')}
            aria-label="Catégorie de destination"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground md:text-sm"
          >
            <option value="">Choisir une catégorie</option>
            {leaves.map((category) => (
              <option key={category.id} value={category.id}>
                {pathLabel(categoryPath(categories, category.id))}
              </option>
            ))}
          </select>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMoving(false)}>
              Annuler
            </Button>
            <Button onClick={() => move.mutate(site)} disabled={target === '' || move.isPending}>
              Déplacer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={labelling} onOpenChange={setLabelling}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Labels et certifications</DialogTitle>
            <DialogDescription>
              {ids.length > 1
                ? `Appliquer une modification aux ${ids.length} plats sélectionnés.`
                : 'Appliquer une modification au plat sélectionné.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex w-fit items-center rounded-lg border border-border bg-muted/40 p-0.5">
            {(['add', 'remove'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                aria-pressed={mode === value}
                className={cn(
                  'rounded-md px-3 py-1 text-sm transition-colors',
                  mode === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                )}
              >
                {value === 'add' ? 'Ajouter' : 'Retirer'}
              </button>
            ))}
          </div>

          <TagPicker items={allTags} selected={tagIds} onChange={setTagIds} />
          <CertificationPicker items={allCerts} selected={certIds} onChange={setCertIds} />

          <DialogFooter>
            <Button variant="ghost" onClick={() => setLabelling(false)}>
              Annuler
            </Button>
            <Button
              onClick={() => label.mutate(site)}
              disabled={(tagIds.length === 0 && certIds.length === 0) || label.isPending}
            >
              {mode === 'add' ? 'Ajouter' : 'Retirer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  return {
    askDelete: () => setConfirming(true),
    askMove: () => setMoving(true),
    askLabels: () => setLabelling(true),
    download,
    dialogs,
  };
}
