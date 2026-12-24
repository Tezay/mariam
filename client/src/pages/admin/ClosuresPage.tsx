import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { closuresApi, type Closure } from '@/lib/api/closures';
import { notify } from '@/lib/toast';
import {
  longDate,
  MONTH_NAMES,
  monthBounds,
  monthGrid,
  parisNow,
  parisToday,
} from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { InlineError } from '@/components/InlineError';
import { getApiErrorMessage, getErrorType } from '@/lib/api/errors';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { ClosuresIllustration } from '@/components/illustrations';
import { Page } from '@/components/layout/Page';
import { ClosureEditor, type ClosureTarget } from './calendar/closure/ClosureEditor';
import { useSitePage, useSiteRef } from '@/contexts/SiteContext';
import { Link } from 'react-router';

const FR_DAYS_SHORT = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

const NO_CLOSURES: Closure[] = [];

function formatDateShort(d: string): string {
  return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

function formatDateRange(start: string, end: string): string {
  return start === end
    ? formatDateShort(start)
    : `${formatDateShort(start)} → ${formatDateShort(end)}`;
}

export function ClosuresPage() {
  const site = useSiteRef();
  const sitePage = useSitePage();
  const role = useOptionalPlace()?.role;
  const canEdit = role === 'admin' || role === 'editor';
  const today = parisToday();

  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['calendar-closures', site.org, site.site, 'all'],
    queryFn: () => closuresApi.list(site),
  });
  const closures = query.data ?? NO_CLOSURES;
  // Every view of the site's closures: this page, the calendar and today's status.
  const reload = () => queryClient.invalidateQueries({ queryKey: ['calendar-closures'] });

  const now = parisNow();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const [editing, setEditing] = useState<ClosureTarget | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [monthStart, monthEnd] = monthBounds(calYear, calMonth);

  const closuresInMonth = useMemo(
    () =>
      closures
        .filter((c) => c.start_date <= monthEnd && c.end_date >= monthStart)
        .sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [closures, monthStart, monthEnd]
  );

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else setCalMonth((m) => m + 1);
  };

  const handleDelete = async (id: number) => {
    setIsDeleting(true);
    try {
      await closuresApi.remove(site, id);
      await reload();
    } catch (err) {
      notify.error(getApiErrorMessage(err, 'Impossible de supprimer la fermeture'));
    } finally {
      setIsDeleting(false);
      setDeletingId(null);
    }
  };

  return (
    <Page
      description="Les jours où le restaurant ferme, annoncés aux étudiants à l'avance."
      action={
        canEdit && (
          <Button onClick={() => setEditing({})} className="gap-2">
            <Plus className="h-4 w-4" />
            Nouvelle fermeture
          </Button>
        )
      }
    >
      <Link
        to={sitePage('/calendar')}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Calendrier
      </Link>

      {query.isPending && (
        <div className="flex flex-col gap-6 md:flex-row">
          <Skeleton className="h-96 rounded-2xl md:w-80 lg:w-96" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
          </div>
        </div>
      )}
      {query.isLoadingError && (
        <InlineError type={getErrorType(query.error)} onRetry={() => query.refetch()} />
      )}

      {query.data && (
        <div className="flex flex-col gap-6 md:flex-row">
          <div className="shrink-0 md:w-80 lg:w-96">
            <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                  aria-label="Mois précédent"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-foreground">
                  {MONTH_NAMES[calMonth]} {calYear}
                </span>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                  aria-label="Mois suivant"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 text-center">
                {FR_DAYS_SHORT.map((d) => (
                  <div key={d} className="py-1 text-xs font-medium text-muted-foreground">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {monthGrid(calYear, calMonth).map((dateStr) => {
                  if (dateStr < monthStart || dateStr > monthEnd) return <div key={dateStr} />;
                  const closure = closures.find(
                    (c) => c.start_date <= dateStr && c.end_date >= dateStr
                  );
                  const isToday = dateStr === today;

                  let roundCls = 'rounded-lg';
                  if (closure && closure.start_date !== closure.end_date) {
                    if (closure.start_date === dateStr) roundCls = 'rounded-l-lg rounded-r-none';
                    else if (closure.end_date === dateStr) roundCls = 'rounded-r-lg rounded-l-none';
                    else roundCls = 'rounded-none';
                  }

                  return (
                    <div key={dateStr} className="aspect-square p-0.5">
                      <button
                        type="button"
                        aria-label={longDate(dateStr)}
                        onClick={() =>
                          setEditing(closure ? { closure } : { start: dateStr, end: dateStr })
                        }
                        disabled={!canEdit}
                        className={cn(
                          'flex h-full w-full items-center justify-center text-sm transition-colors',
                          roundCls,
                          closure
                            ? 'bg-red-100 font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300'
                            : 'text-foreground',
                          isToday && 'ring-2 ring-inset ring-primary',
                          canEdit && (closure ? 'hover:opacity-80' : 'hover:bg-muted')
                        )}
                      >
                        {Number(dateStr.slice(-2))}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-4 border-t border-border pt-1">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-block h-3 w-3 rounded bg-red-100 dark:bg-red-950/40" />
                  Fermeture active
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-block h-3 w-3 rounded ring-2 ring-primary" />
                  Aujourd'hui
                </div>
              </div>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {MONTH_NAMES[calMonth]} {calYear}
            </h2>

            {closuresInMonth.length === 0 ? (
              <EmptyState
                illustration={<ClosuresIllustration />}
                title={`Aucune fermeture en ${MONTH_NAMES[calMonth].toLowerCase()}`}
                description="Déclarez un jour ou une période, ou créez d'un coup les jours fériés et les vacances."
                action={
                  canEdit && (
                    <Button onClick={() => setEditing({})} className="gap-2">
                      <Plus className="h-4 w-4" />
                      Nouvelle fermeture
                    </Button>
                  )
                }
              />
            ) : (
              <div className="flex flex-col gap-2">
                {closuresInMonth.map((closure) => {
                  const isCurrent = closure.start_date <= today && closure.end_date >= today;
                  const isPast = closure.end_date < today;
                  const isConfirmingDelete = deletingId === closure.id;

                  return (
                    <div
                      key={closure.id}
                      className={`flex items-start gap-3 rounded-xl border bg-card p-4 ${
                        isCurrent
                          ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/20'
                          : isPast
                            ? 'opacity-60'
                            : 'border-border'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          {isCurrent && (
                            <Badge className="shrink-0 bg-red-500 text-xs text-white">
                              EN COURS
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-foreground">
                          {formatDateRange(closure.start_date, closure.end_date)}
                        </p>
                        {closure.reason && (
                          <p className="mt-0.5 text-sm text-muted-foreground">{closure.reason}</p>
                        )}
                        {closure.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {closure.description}
                          </p>
                        )}

                        {isConfirmingDelete && (
                          <div className="mt-3 flex gap-2">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={isDeleting}
                              onClick={() => handleDelete(closure.id)}
                            >
                              Supprimer
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isDeleting}
                              onClick={() => setDeletingId(null)}
                            >
                              Annuler
                            </Button>
                          </div>
                        )}
                      </div>

                      {canEdit && !isConfirmingDelete && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Actions sur la fermeture"
                              className="h-8 w-8 shrink-0"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditing({ closure })}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Modifier
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setDeletingId(closure.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Supprimer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ClosureEditor
        open={editing !== null}
        closure={editing?.closure}
        prefillStart={editing?.start}
        prefillEnd={editing?.end}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void reload();
        }}
      />
    </Page>
  );
}
