import { Calendar, GraduationCap, Info } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { holidaysApi, type SchoolHoliday, type SchoolZone } from '@/lib/api/holidays';
import { parisToday, parisYear } from '@/lib/date-utils';
import { ClosureProposals } from './ClosureProposals';
import type { SettingsState } from './useSettingsState';

const ZONES: SchoolZone[] = ['A', 'B', 'C'];

async function publicHolidays(year: number): Promise<SchoolHoliday[]> {
  return (await holidaysApi.list(year)).map(({ date, description }) => ({
    start_date: date,
    end_date: date,
    description,
  }));
}

/** The API answers two school years: the one starting in `year` is kept. */
async function schoolYear(year: number, zone: SchoolZone): Promise<SchoolHoliday[]> {
  return (await holidaysApi.listSchool(year, zone)).filter(
    ({ start_date }) => start_date >= `${year}-09-01` && start_date < `${year + 1}-09-01`
  );
}

export function CalendriersTab({ state }: { state: SettingsState }) {
  const { calendar, updateCalendar } = state;
  const zone = calendar.school_vacation_zone ?? 'A';
  const year = parisYear();
  const years = [year - 1, year, year + 1];

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-start gap-3 px-4 py-3.5">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Jours fériés français</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Source : calendrier.api.gouv.fr · Affichés dans la vue annuelle
            </p>
          </div>
          <Switch
            checked={calendar.show_public_holidays}
            onCheckedChange={(checked) => updateCalendar({ show_public_holidays: checked })}
            aria-label="Afficher les jours fériés"
          />
        </div>
        <ClosureProposals
          years={years}
          yearLabel={String}
          initialYear={year}
          load={publicHolidays}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-start gap-3 px-4 py-3.5">
          <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Vacances scolaires</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Affichées dans la vue annuelle</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <select
              aria-label="Zone de vacances scolaires"
              value={zone}
              onChange={(e) =>
                updateCalendar({ school_vacation_zone: e.target.value as SchoolZone })
              }
              className="rounded-xl border border-border bg-background px-2 py-1 text-base focus:outline-none focus:ring-2 focus:ring-primary md:text-sm"
            >
              {ZONES.map((option) => (
                <option key={option} value={option}>
                  Zone {option}
                </option>
              ))}
            </select>
            <Switch
              checked={calendar.show_school_vacations}
              onCheckedChange={(checked) =>
                updateCalendar({ show_school_vacations: checked, school_vacation_zone: zone })
              }
              aria-label="Afficher les vacances scolaires"
            />
          </div>
        </div>
        <ClosureProposals
          key={zone}
          years={years}
          yearLabel={(first) => `Année scolaire ${first}-${first + 1}`}
          initialYear={parisToday() >= `${year}-09-01` ? year : year - 1}
          load={(first) => schoolYear(first, zone)}
        />
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Les fermetures créées peuvent être modifiées ou supprimées une à une depuis le calendrier.
      </div>
    </div>
  );
}
