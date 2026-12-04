import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ImageOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dishesApi, type DishSort } from '@/lib/api/dishes';
import { orgApi, type OrgCatalogSort } from '@/lib/api/org';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { CatalogueIllustration, SearchIllustration } from '@/components/illustrations';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { useOrgRef } from '@/hooks/useOrgRef';
import { useDebounce } from '@/hooks/useDebounce';
import { downloadBlob } from '@/lib/download';
import { notify } from '@/lib/toast';
import { CatalogueImportDialog } from '@/pages/admin/catalogue/CatalogueImportDialog';
import {
  ORG_SORTS,
  SITE_SORTS,
  rowFromDish,
  rowFromPooled,
  type CatalogRow,
  type CatalogScope,
} from './catalog-row';
import { useCatalogFilters } from './hooks/useCatalogFilters';
import { useCatalogueMeta } from './hooks/useCatalogueMeta';
import { isAscending, nextSort } from './rules';
import { useRubberBand } from '@/hooks/useRubberBand';
import { TourHost } from '@/features/tour/TourHost';
import { useBulkActions } from './hooks/useBulkActions';
import { BulkBar } from './ui/BulkBar';
import { DishContextMenu } from './ui/DishContextMenu';
import { CatalogToolbar } from './ui/CatalogToolbar';
import { DishCards, DishCardsSkeleton } from './ui/DishCards';
import { DishTable } from './ui/DishTable';
import { DishCreateDialog } from './DishCreateDialog';
import { DishGroupPanel } from './DishGroupPanel';
import { LANDING_PATH, sitePath } from '@/lib/dashboard-routes';

const PAGE_SIZE = 24;
const VIEW_KEY = 'mariam-catalogue-view';
// Holds the count it was hidden at: more dishes without a photo bring it back.
const PHOTO_HINT_KEY = 'mariam-catalogue-photo-hint';

export function CatalogView({ scope }: { scope: CatalogScope }) {
  const isOrg = scope === 'org';
  // The site scope renders inside the site's pages, which provide it.
  const site = useOptionalSiteRef();
  const org = useOrgRef();
  const navigate = useNavigate();
  const base = site ? sitePath(site) : LANDING_PATH;
  const queryClient = useQueryClient();
  const { filters, patch, activeCount, clear } = useCatalogFilters('usage');
  const query = useDebounce(filters.q, 300);

  const [view, setView] = useState<'cards' | 'list'>(
    () => (localStorage.getItem(VIEW_KEY) as 'cards' | 'list') ?? 'cards'
  );
  const [photoHintHiddenAt, setPhotoHintHiddenAt] = useState(() =>
    Number(localStorage.getItem(PHOTO_HINT_KEY) ?? 0)
  );
  // The name the creation starts from; null while it is closed.
  const [createName, setCreateName] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [groupName, setGroupName] = useState<string | null>(null);
  // A dish page sends its own id here to open the selection already started.
  const preselected = (useLocation().state as { compare?: number } | null)?.compare;
  const [selected, setSelected] = useState<Set<string> | null>(
    preselected ? new Set([String(preselected)]) : null
  );
  const [contextKey, setContextKey] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<string | null>(null);

  const chooseView = (mode: 'cards' | 'list') => {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  };

  const meta = useCatalogueMeta(isOrg ? null : site);

  const shared = {
    q: query || undefined,
    period: filters.period,
    order: filters.order ?? undefined,
  };
  const siteFilters = {
    ...shared,
    new_only: filters.newOnly && filters.period !== 'all' ? true : undefined,
    category_ids: filters.categoryIds.join(',') || undefined,
    tag_ids: filters.tagIds.join(',') || undefined,
    certification_ids: filters.certIds.join(',') || undefined,
    rated: filters.rated || undefined,
    photo: filters.noPhoto ? ('missing' as const) : undefined,
    idle: filters.idle ?? undefined,
  };

  const siteQuery = useInfiniteQuery({
    queryKey: [
      'catalogue',
      site,
      query,
      filters.sort,
      filters.order,
      filters.period,
      filters.newOnly,
      filters.categoryIds,
      filters.tagIds,
      filters.certIds,
      filters.rated,
      filters.noPhoto,
      filters.idle,
    ],
    queryFn: ({ pageParam }) =>
      dishesApi.list(site!, {
        ...siteFilters,
        sort: filters.sort as DishSort,
        page: pageParam,
        per_page: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.length * PAGE_SIZE < last.total_count ? pages.length + 1 : undefined,
    enabled: !isOrg && site !== null,
  });

  const orgQuery = useInfiniteQuery({
    queryKey: ['org', 'catalog', org, query, filters.sort, filters.order, filters.period],
    queryFn: ({ pageParam }) =>
      orgApi.getCatalog(org!, {
        ...shared,
        q: query,
        sort: filters.sort as OrgCatalogSort,
        page: pageParam,
        per_page: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.length * PAGE_SIZE < last.total_count ? pages.length + 1 : undefined,
    enabled: isOrg && org !== null,
  });

  const { data: withoutPhoto } = useQuery({
    queryKey: ['catalogue', 'without-photo', site],
    queryFn: async () =>
      (await dishesApi.list(site!, { photo: 'missing', per_page: 1 })).total_count,
    enabled: !isOrg && site !== null,
  });

  const active = isOrg ? orgQuery : siteQuery;
  const rows: CatalogRow[] = isOrg
    ? (orgQuery.data?.pages ?? []).flatMap((page) => page.items.map(rowFromPooled))
    : (siteQuery.data?.pages ?? []).flatMap((page) => page.items.map(rowFromDish));
  const total = (isOrg ? orgQuery : siteQuery).data?.pages[0]?.total_count;

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = active;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !isFetchingNextPage) fetchNextPage();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const sortBy = useCallback(
    (picked: string) => patch(nextSort(filters, picked)),
    [filters, patch]
  );

  const toggleKeys = (keys: string[]) =>
    setSelected((current) => {
      const next = new Set(current ?? []);
      for (const key of keys) {
        if (next.has(key)) next.delete(key);
        else next.add(key);
      }
      return next;
    });

  const selectOnly = (keys: string[]) => setSelected(new Set(keys));

  /** Click, Ctrl/Cmd-click and Shift-click, as a file explorer reads them. */
  const activate = (row: CatalogRow, event: React.MouseEvent) => {
    if (isOrg) {
      setGroupName(row.key);
      return;
    }
    const additive = event.metaKey || event.ctrlKey;
    if (event.shiftKey && anchor.current) {
      const from = rows.findIndex((item) => item.key === anchor.current);
      const to = rows.findIndex((item) => item.key === row.key);
      if (from !== -1 && to !== -1) {
        const [start, end] = from < to ? [from, to] : [to, from];
        const range = rows.slice(start, end + 1).map((item) => item.key);
        if (additive || selected) toggleKeys(range);
        else selectOnly(range);
        return;
      }
    }
    anchor.current = row.key;
    if (additive || selected) {
      toggleKeys([row.key]);
      return;
    }
    navigate(`${base}/catalogue/${row.key}`);
  };

  const exportCsv = async () => {
    try {
      downloadBlob(await dishesApi.exportCsv(site!, siteFilters), 'catalogue.csv');
    } catch {
      notify.error("L'export a échoué");
    }
  };

  const lasso = useRubberBand({
    containerRef: listRef,
    itemSelector: '[data-dish-key]',
    enabled: !isOrg,
    mouseOnly: true,
    onSelect: (elements) =>
      selectOnly(elements.map((element) => element.dataset.dishKey ?? '').filter(Boolean)),
  });

  const selectedKeys = selected ? [...selected] : [];
  // An org row keys on a pooled name, not on a dish id: no bulk action there.
  const bulk = useBulkActions({
    site: isOrg ? null : site,
    ids: isOrg ? [] : selectedKeys.map(Number),
    categories: meta?.categories ?? [],
    allTags: meta?.allTags ?? [],
    allCerts: meta?.allCerts ?? [],
    onDone: () => setSelected(null),
  });

  const compare = (keys: string[]) => navigate(`${base}/catalogue/compare?ids=${keys.join(',')}`);

  const ascending = isAscending(filters.sort, filters.order);
  const empty = query ? (
    <EmptyState
      illustration={<SearchIllustration />}
      title={`Aucun plat ne correspond à «\u00a0${query}\u00a0»`}
      description={isOrg ? "Vérifiez l'orthographe." : "Vérifiez l'orthographe, ou créez ce plat."}
      action={!isOrg && <Button onClick={() => setCreateName(query)}>Créer ce plat</Button>}
    />
  ) : activeCount > 0 ? (
    <EmptyState
      illustration={<SearchIllustration />}
      title="Aucun plat avec ces filtres"
      description="Retirez un filtre pour élargir la liste."
      action={
        <Button variant="outline" onClick={clear}>
          Effacer les filtres
        </Button>
      }
    />
  ) : isOrg ? (
    <EmptyState
      illustration={<CatalogueIllustration />}
      title="Le catalogue est vide"
      description="Les plats apparaîtront ici dès que vos sites en créeront."
    />
  ) : (
    <EmptyState
      illustration={<CatalogueIllustration />}
      title="Votre catalogue est vide"
      description="Importez vos plats depuis un tableur, ou ajoutez-les au fil des menus."
      action={
        <>
          <Button onClick={() => setImportOpen(true)}>Importer un fichier</Button>
          <Button variant="outline" onClick={() => setCreateName('')}>
            Ajouter un plat
          </Button>
        </>
      }
    />
  );

  const list = (
    <div
      ref={listRef}
      data-tour="catalog-list"
      className="relative"
      onContextMenu={(event) => {
        lasso.reset();
        const key = (event.target as HTMLElement).closest<HTMLElement>('[data-dish-key]')?.dataset
          .dishKey;
        setContextKey(key ?? null);
        // A dish outside the selection becomes the selection, so every action
        // below reads the same list whether it was opened from here or the bar.
        if (key && !selected?.has(key)) selectOnly([key]);
      }}
      {...lasso.handlers}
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
      <div className={view === 'list' ? 'lg:hidden' : ''}>
        <DishCards
          rows={rows}
          scope={scope}
          onActivate={activate}
          categories={meta?.categories}
          selection={selected ?? undefined}
        />
      </div>
      {view === 'list' && (
        <div className="hidden lg:block">
          <DishTable
            rows={rows}
            scope={scope}
            sort={filters.sort}
            ascending={ascending}
            onSort={sortBy}
            onActivate={activate}
            categories={meta?.categories}
            selection={selected ?? undefined}
          />
        </div>
      )}
    </div>
  );

  const withMenu = bulk && (
    <DishContextMenu
      count={selectedKeys.length}
      targetName={contextKey ? (rows.find((row) => row.key === contextKey)?.name ?? null) : null}
      actions={bulk}
      onClose={() => setContextKey(null)}
      onOpen={() => contextKey && navigate(`${base}/catalogue/${contextKey}`)}
      onDeselect={() => setSelected(null)}
      onCompare={() => compare(selectedKeys)}
    >
      {list}
    </DishContextMenu>
  );

  return (
    <div className="space-y-4">
      <CatalogToolbar
        filters={filters}
        patch={patch}
        activeCount={activeCount}
        clear={clear}
        sorts={isOrg ? ORG_SORTS : SITE_SORTS}
        ascending={ascending}
        onSort={sortBy}
        categories={meta?.categories}
        allTags={meta?.allTags}
        allCerts={meta?.allCerts}
        total={total}
        view={view}
        onViewChange={chooseView}
        selecting={selected !== null}
        onToggleSelect={isOrg ? undefined : () => setSelected(selected ? null : new Set())}
        onCreate={isOrg ? undefined : () => setCreateName('')}
        onImport={isOrg ? undefined : () => setImportOpen(true)}
        onExport={isOrg ? undefined : exportCsv}
      />

      {!isOrg && !filters.noPhoto && (withoutPhoto ?? 0) > photoHintHiddenAt && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
          <ImageOff
            className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block"
            aria-hidden
          />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-foreground">
              {withoutPhoto} {withoutPhoto === 1 ? "plat n'a" : "plats n'ont"} pas de photo.
            </p>
            <p className="text-muted-foreground">
              Une photo aide les étudiants à reconnaître le plat sur la page publique.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => patch({ noPhoto: true })}>
              Voir ces plats
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                localStorage.setItem(PHOTO_HINT_KEY, String(withoutPhoto));
                setPhotoHintHiddenAt(withoutPhoto ?? 0);
              }}
            >
              Masquer
            </Button>
          </div>
        </div>
      )}

      {active.isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Catalogue indisponible"
          description="Les plats n'ont pas pu être chargés. Réessayez dans un instant."
        />
      ) : active.isPending ? (
        <DishCardsSkeleton />
      ) : rows.length === 0 ? (
        empty
      ) : (
        <>
          {withMenu ?? list}

          <div ref={sentinel} aria-hidden className="h-px" />
          {isFetchingNextPage && <DishCardsSkeleton count={3} />}
        </>
      )}

      {selected && bulk && (
        <BulkBar
          count={selected.size}
          actions={bulk}
          onClear={() => setSelected(null)}
          onCompare={() => compare(selectedKeys)}
        />
      )}

      {/* Two of its three steps aim at dishes, so an empty catalogue waits. */}
      <TourHost tour="catalog" enabled={!isOrg && rows.length > 0} />

      {!isOrg && (
        <>
          {bulk?.dialogs}
          <DishCreateDialog
            key={createName ?? ''}
            open={createName !== null}
            initialName={createName ?? ''}
            categories={meta?.categories ?? []}
            onClose={() => setCreateName(null)}
          />
          <CatalogueImportDialog
            open={importOpen}
            categories={meta?.categories ?? []}
            allTags={meta?.allTags ?? []}
            allCerts={meta?.allCerts ?? []}
            onClose={() => setImportOpen(false)}
            onImported={() => queryClient.invalidateQueries({ queryKey: ['catalogue'] })}
          />
        </>
      )}

      {isOrg && <DishGroupPanel normalizedName={groupName} onClose={() => setGroupName(null)} />}
    </div>
  );
}
