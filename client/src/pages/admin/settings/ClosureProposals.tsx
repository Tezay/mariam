import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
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
import { useSiteRef } from '@/contexts/SiteContext';
import { closuresApi } from '@/lib/api/closures';
import { getApiErrorMessage } from '@/lib/api/errors';
import type { SchoolHoliday } from '@/lib/api/holidays';
import { longDate } from '@/lib/date-utils';
import { notify } from '@/lib/toast';

function daysOf({ start_date, end_date }: SchoolHoliday): string {
  const day = (date: string) => longDate(date, { weekday: false, year: true });
  return start_date === end_date ? day(start_date) : `du ${day(start_date)} au ${day(end_date)}`;
}

function closures(count: number): string {
  return `${count} fermeture${count > 1 ? 's' : ''}`;
}

/** Closures to create from a list of holidays, stored at once rather than by the save bar. */
export function ClosureProposals({
  years,
  yearLabel,
  initialYear,
  load,
}: {
  years: number[];
  yearLabel: (year: number) => string;
  initialYear: number;
  load: (year: number) => Promise<SchoolHoliday[]>;
}) {
  const site = useSiteRef();
  const queryClient = useQueryClient();
  const [year, setYear] = useState(initialYear);
  const [periods, setPeriods] = useState<SchoolHoliday[] | null>(null);
  const [ignored, setIgnored] = useState<SchoolHoliday[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const selected = periods?.filter((period) => !ignored.includes(period)) ?? [];

  const handleLoad = async () => {
    setIsLoading(true);
    setIgnored([]);
    try {
      setPeriods(await load(year));
    } catch (error) {
      setPeriods(null);
      notify.error(getApiErrorMessage(error, "Ces dates n'ont pas pu être chargées."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreate = async () => {
    setIsCreating(true);
    let created = 0;
    try {
      for (const period of selected) {
        await closuresApi.create(site, {
          start_date: period.start_date,
          end_date: period.end_date,
          reason: period.description,
        });
        created += 1;
        // Out of the list as soon as it exists: trying again after a failure creates no double.
        setPeriods((previous) => previous && previous.filter((other) => other !== period));
      }
      notify.success(`${closures(created)} créée${created > 1 ? 's' : ''}`);
      setPeriods(null);
    } catch (error) {
      notify.error(
        getApiErrorMessage(error, "La création s'est interrompue."),
        `${closures(created)} sur ${selected.length} créée${created > 1 ? 's' : ''}. Celles qui restent sont encore cochées.`
      );
    } finally {
      setIsCreating(false);
      setConfirming(false);
      queryClient.invalidateQueries({ queryKey: ['calendar-closures'] });
    }
  };

  return (
    <div className="space-y-3 border-t border-border bg-muted/30 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Créer des fermetures
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Année"
          value={year}
          disabled={isLoading}
          onChange={(e) => {
            setYear(Number(e.target.value));
            setPeriods(null);
          }}
          className="rounded-xl border border-border bg-background px-3 py-1.5 text-base focus:outline-none focus:ring-2 focus:ring-primary md:text-sm"
        >
          {years.map((option) => (
            <option key={option} value={option}>
              {yearLabel(option)}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          onClick={handleLoad}
          disabled={isLoading}
          className="rounded-xl"
        >
          {isLoading ? 'Chargement…' : 'Charger les dates'}
        </Button>
      </div>

      {periods?.length === 0 && (
        <p className="text-sm italic text-muted-foreground">Aucune date pour cette année.</p>
      )}

      {periods !== null && periods.length > 0 && (
        <>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {periods.map((period) => (
              <li key={`${period.start_date}/${period.end_date}/${period.description}`}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted/50">
                  <input
                    type="checkbox"
                    checked={!ignored.includes(period)}
                    onChange={(e) =>
                      setIgnored(
                        e.target.checked
                          ? ignored.filter((other) => other !== period)
                          : [...ignored, period]
                      )
                    }
                    className="rounded border-border accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{period.description}</span>
                    <span className="block text-xs text-muted-foreground">{daysOf(period)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex justify-end">
            <Button
              size="sm"
              disabled={selected.length === 0}
              onClick={() => setConfirming(true)}
              className="gap-2 rounded-xl"
            >
              <Plus className="h-3.5 w-3.5" />
              Créer {closures(selected.length)}
            </Button>
          </div>
        </>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Créer {closures(selected.length)} ?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>Le restaurant sera annoncé fermé à ces dates :</p>
                <ul className="mt-2 space-y-0.5">
                  {selected.map((period) => (
                    <li key={`${period.start_date}/${period.description}`} className="text-sm">
                      · {period.description} ({daysOf(period)})
                    </li>
                  ))}
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCreating}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Kept open until the last closure is stored.
                e.preventDefault();
                void handleCreate();
              }}
              disabled={isCreating}
            >
              {isCreating ? 'Création…' : 'Confirmer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
