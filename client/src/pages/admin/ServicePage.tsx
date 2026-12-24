import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useSiteRef, useSitePage } from '@/contexts/SiteContext';
import { menusApi, type Menu, type MenuItem } from '@/lib/api/menus';
import { menuItems, withItem } from '@/lib/menu-tree';
import type { ServiceHours, SiteTodo } from '@/lib/api/sites';
import { getApiErrorMessage, getErrorType } from '@/lib/api/errors';
import { publicPageUrl } from '@/lib/public-page';
import { addDays, formatParisTime, longDate, parisToday, weekdayOf } from '@/lib/date-utils';
import { formatTime } from '@/lib/service-utils';
import { notify } from '@/lib/toast';
import { useServiceToday } from '@/hooks/useServiceToday';
import { useSiteTodo } from '@/features/setup/useSiteTodo';
import { InlineError } from '@/components/InlineError';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { ClosuresIllustration, ServiceIllustration } from '@/components/illustrations';
import { Page } from '@/components/layout/Page';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { TagIcon } from '@/components/TagIcon';
import {
  ChefHat,
  Clock,
  Pencil,
  AlertTriangle,
  Maximize2,
  Minimize2,
  ExternalLink,
  PackageX,
} from 'lucide-react';
import { CapacityCard } from './service/CapacityCard';

/** When the site next opens, today's service excepted once it has begun. */
function nextServiceLabel(
  opensToday: string | null,
  next: SiteTodo['next_service'],
  hours: ServiceHours
): string {
  if (opensToday) return `Prochain service\u00a0: aujourd'hui à ${formatTime(opensToday)}`;
  if (!next) return 'Aucun service prévu prochainement.';
  const day = next.date === addDays(parisToday(), 1) ? 'demain' : longDate(next.date);
  const slot = hours[String(weekdayOf(next.date))];
  return `Prochain service\u00a0: ${day}${slot ? ` à ${formatTime(slot.open)}` : ''}`;
}

interface ItemRowProps {
  item: MenuItem;
  isToggling: boolean;
  onToggle: () => void;
}

function ItemRow({ item, isToggling, onToggle }: ItemRowProps) {
  const isOut = item.is_out_of_stock;
  const { name, tags } = item.dish;

  return (
    <div
      className={`flex min-h-[52px] items-start gap-3 rounded-xl border px-3 py-3 transition-colors ${
        isOut
          ? 'border-amber-200 bg-amber-50 dark:border-amber-800/30 dark:bg-amber-950/20'
          : 'border-border bg-card'
      }`}
    >
      <Switch
        checked={!isOut}
        onCheckedChange={onToggle}
        disabled={isToggling}
        className={isOut ? 'mt-0.5 data-[state=unchecked]:bg-amber-400' : 'mt-0.5'}
        aria-label={`${name} : ${isOut ? 'remettre en stock' : 'signaler une rupture'}`}
      />
      <div className="min-w-0 flex-1">
        <p
          className={`text-sm font-medium leading-snug ${isOut ? 'text-muted-foreground line-through' : 'text-foreground'}`}
        >
          {name}
        </p>
        {tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <Badge
                key={tag.id}
                variant="outline"
                className="gap-1 px-1.5 py-0 text-[0.625rem] font-normal"
              >
                <TagIcon name={tag.icon} className="h-2.5 w-2.5" />
                {tag.label}
              </Badge>
            ))}
          </div>
        )}
      </div>
      {isOut && (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[0.625rem] font-semibold text-amber-600 dark:text-amber-400">
          <PackageX className="h-3 w-3" />
          {item.out_of_stock_at
            ? `Épuisé à ${formatParisTime(new Date(item.out_of_stock_at))}`
            : 'Épuisé'}
        </span>
      )}
    </div>
  );
}

interface SummaryCardProps {
  lastUpdated: Date;
  duringService: boolean;
  nextService: string;
  outOfStockCount: number;
  totalCount: number;
  hasMenu: boolean;
}

function SummaryCard({
  lastUpdated,
  duringService,
  nextService,
  outOfStockCount,
  totalCount,
  hasMenu,
}: SummaryCardProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="text-sm font-semibold text-foreground first-letter:uppercase">
          {longDate(parisToday())}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground/70">
          Mis à jour à {formatParisTime(lastUpdated)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            duringService
              ? 'bg-green-500/10 text-green-600 dark:text-green-400'
              : 'bg-muted text-muted-foreground'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${duringService ? 'animate-pulse bg-green-500' : 'bg-muted-foreground/50'}`}
          />
          {duringService ? 'En service' : 'Hors service'}
        </span>
        {hasMenu && totalCount > 0 && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              outOfStockCount > 0
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            <AlertTriangle className="h-3 w-3" />
            {outOfStockCount} / {totalCount} rupture{outOfStockCount > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {!duringService && (
        <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">{nextService}</p>
        </div>
      )}
    </div>
  );
}

interface ChefNoteCardProps {
  value: string;
  saving: boolean;
  onChange: (v: string) => void;
  onBlur: () => void;
}

function ChefNoteCard({ value, saving, onChange, onBlur }: ChefNoteCardProps) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <label
          htmlFor="service-chef-note"
          className="flex items-center gap-1.5 text-sm font-medium text-foreground"
        >
          <ChefHat className="h-4 w-4 text-muted-foreground" />
          Note du chef
        </label>
        {saving && <span className="text-xs text-muted-foreground">Enregistrement…</span>}
      </div>
      <textarea
        id="service-chef-note"
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder="Message affiché avec le menu…"
        maxLength={300}
        className="w-full resize-none rounded-lg border border-border bg-background px-2.5 py-2 text-base outline-none transition-shadow focus:ring-2 focus:ring-primary md:text-sm"
      />
      <p className="text-right text-[0.625rem] text-muted-foreground">{value.length}/300</p>
    </div>
  );
}

interface ActionsCardProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenEditor: () => void;
}

function ActionsCard({ isFullscreen, onToggleFullscreen, onOpenEditor }: ActionsCardProps) {
  const site = useSiteRef();
  return (
    <div className="space-y-1 rounded-xl border border-border bg-card p-2">
      <Button
        variant="ghost"
        className="h-9 w-full justify-start gap-2.5"
        onClick={() => window.open(publicPageUrl(site.org, site.site), '_blank')}
      >
        <ExternalLink className="h-4 w-4 text-muted-foreground" />
        Aperçu écran public
      </Button>
      <Button
        variant="ghost"
        className="h-9 w-full justify-start gap-2.5"
        onClick={onToggleFullscreen}
      >
        {isFullscreen ? (
          <Minimize2 className="h-4 w-4 text-muted-foreground" />
        ) : (
          <Maximize2 className="h-4 w-4 text-muted-foreground" />
        )}
        {isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
      </Button>
      <Button variant="ghost" className="h-9 w-full justify-start gap-2.5" onClick={onOpenEditor}>
        <Pencil className="h-4 w-4 text-muted-foreground" />
        Ouvrir l'éditeur complet
      </Button>
    </div>
  );
}

export function ServicePage() {
  const navigate = useNavigate();
  const sitePage = useSitePage();
  const site = useSiteRef();
  const queryClient = useQueryClient();
  const service = useServiceToday(site);
  const { today, closure } = service;
  const nextService = useSiteTodo(site).data?.next_service ?? null;

  const menuKey = ['service-menu', site.org, site.site, today];
  const menuQuery = useQuery({
    queryKey: menuKey,
    queryFn: () => menusApi.get(site, today),
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const menu = menuQuery.data ?? null;

  const [togglingIds, setTogglingIds] = useState<number[]>([]);
  // What is being typed, so that the minute's refresh does not write over it.
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const items = menu ? menuItems(menu) : [];
  const published = menu?.status === 'published';
  const serviceDay = service.site?.service_days.includes(weekdayOf(today)) ?? false;
  const hours = service.site?.service_hours ?? {};
  const opensToday =
    service.status?.color === 'amber' ? hours[String(weekdayOf(today))].open : null;

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  };

  const handleToggleStock = async (item: MenuItem) => {
    if (togglingIds.includes(item.id)) return;
    setTogglingIds((ids) => [...ids, item.id]);
    try {
      const updated = await menusApi.setItemStock(site, today, item.id, !item.is_out_of_stock);
      await queryClient.cancelQueries({ queryKey: menuKey });
      queryClient.setQueryData<Menu | null>(menuKey, (prev) => prev && withItem(prev, updated));
    } catch (error) {
      notify.error(getApiErrorMessage(error, "La rupture n'a pas été enregistrée."));
    } finally {
      setTogglingIds((ids) => ids.filter((id) => id !== item.id));
    }
  };

  const handleNoteBlur = async () => {
    if (!menu || noteDraft === null) return;
    if (noteDraft === (menu.chef_note ?? '')) {
      setNoteDraft(null);
      return;
    }
    setNoteSaving(true);
    try {
      const updated = await menusApi.setChefNote(site, today, noteDraft || null);
      await queryClient.cancelQueries({ queryKey: menuKey });
      queryClient.setQueryData(menuKey, updated);
      setNoteDraft((draft) => (draft === noteDraft ? null : draft));
    } catch (error) {
      notify.error(getApiErrorMessage(error, "La note n'a pas été enregistrée."));
    } finally {
      setNoteSaving(false);
    }
  };

  const renderCategory = (category: Menu['categories'][number]) => {
    const { items: dishes = [], subcategories = [] } = category;
    if (subcategories.length > 0) {
      const filled = subcategories.filter((sub) => sub.items?.length);
      if (filled.length === 0) return null;
      return (
        <div key={category.id} className="space-y-4">
          <h3 className="font-semibold text-foreground">{category.label}</h3>
          <div className="space-y-4 border-l-2 border-border pl-4">
            {filled.map(renderCategory)}
          </div>
        </div>
      );
    }
    if (dishes.length === 0) return null;
    return (
      <div key={category.id} className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {category.label}
        </p>
        <div className="space-y-1.5">
          {dishes.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              isToggling={togglingIds.includes(item.id)}
              onToggle={() => handleToggleStock(item)}
            />
          ))}
        </div>
      </div>
    );
  };

  const loadError = service.error ?? (menuQuery.isLoadingError ? menuQuery.error : null);
  if (loadError) {
    return (
      <Page>
        <InlineError
          type={getErrorType(loadError)}
          onRetry={() => {
            service.retry();
            void menuQuery.refetch();
          }}
        />
      </Page>
    );
  }

  if (service.isLoading || menuQuery.isPending) {
    return (
      <Page>
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="order-2 space-y-6 lg:order-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3.5 w-20" />
                {Array.from({ length: i === 0 ? 3 : 2 }).map((_, j) => (
                  <Skeleton key={j} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ))}
          </div>
          <div className="order-1 space-y-4 lg:order-2">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="order-2 min-w-0 lg:order-1">
          {closure || (!serviceDay && !published) ? (
            <EmptyState
              illustration={<ClosuresIllustration />}
              title="Restaurant fermé aujourd'hui"
              description={closure?.reason ?? "Aucun service n'est prévu ce jour."}
            />
          ) : !published ? (
            <EmptyState
              illustration={<ServiceIllustration />}
              title="Aucun menu publié aujourd'hui"
              description="Publiez le menu du jour pour suivre les ruptures et la capacité pendant le service."
              action={
                <Button onClick={() => navigate(sitePage(`/calendar?date=${today}`))}>
                  Ouvrir le calendrier
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">{menu.categories.map(renderCategory)}</div>
          )}
        </div>

        <aside className="order-1 space-y-4 self-start lg:sticky lg:top-6 lg:order-2">
          <SummaryCard
            lastUpdated={new Date(menuQuery.dataUpdatedAt)}
            duringService={service.status?.isOpen ?? false}
            nextService={nextServiceLabel(opensToday, nextService, hours)}
            outOfStockCount={items.filter((item) => item.is_out_of_stock).length}
            totalCount={items.length}
            hasMenu={published}
          />
          {!closure && (serviceDay || published) && service.site?.service_capacity != null && (
            <CapacityCard capacity={service.site.service_capacity} />
          )}
          {published && (
            <ChefNoteCard
              value={noteDraft ?? menu.chef_note ?? ''}
              saving={noteSaving}
              onChange={setNoteDraft}
              onBlur={handleNoteBlur}
            />
          )}
          <ActionsCard
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onOpenEditor={() => navigate(sitePage(`/calendar?date=${today}`))}
          />
        </aside>
      </div>
    </Page>
  );
}
