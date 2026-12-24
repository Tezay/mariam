import { useState, useEffect } from 'react';
import { holidaysApi } from '@/lib/api/holidays';
import type { CalendarSettings } from '@/lib/api/sites';
import { addDays, MONTH_NAMES, monthBounds, monthGrid, parisToday } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import type { CalendarData } from '../useCalendarData';
import type { DesktopView } from '../CalendarToolbar';
import { ClosureEditor, type ClosureTarget } from '../closure/ClosureEditor';
import { CLOSURE_HATCH_STYLE } from '../closure/closureStyle';
import { useClosureDrag } from '../closure/useClosureDrag';

const FR_DAYS_MINI = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

interface MiniMonthProps {
  year: number;
  month: number;
  today: string;
  data: CalendarData;
  drag: ReturnType<typeof useClosureDrag>;
  canEdit: boolean;
  joursFeries: Record<string, string>;
  vacanceDates: Set<string>;
  onMonthClick: () => void;
}

function MiniMonth({
  year,
  month,
  today,
  data,
  drag,
  canEdit,
  joursFeries,
  vacanceDates,
  onMonthClick,
}: MiniMonthProps) {
  const [firstDay, lastDay] = monthBounds(year, month);

  return (
    <div className="select-none rounded-2xl border border-border bg-card p-3">
      <button
        type="button"
        onClick={onMonthClick}
        className="mb-2 w-full text-left text-xs font-semibold text-foreground transition-colors hover:text-primary"
      >
        {MONTH_NAMES[month]}
      </button>

      <div className="mb-1 grid grid-cols-7">
        {FR_DAYS_MINI.map((d, i) => (
          <div key={i} className="text-center text-[0.5625rem] font-medium text-muted-foreground">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5">
        {monthGrid(year, month).map((date) => {
          const isCurrentMonth = date >= firstDay && date <= lastDay;
          const dayNum = parseInt(date.split('-')[2], 10);
          const isToday = date === today;
          const closure = data[date]?.closure ?? null;
          const isClosure = !!closure && isCurrentMonth;
          const hasEvent = (data[date]?.events?.length ?? 0) > 0 && isCurrentMonth && !isClosure;
          const ferieDesc = isCurrentMonth ? (joursFeries[date] ?? null) : null;
          const isVacance = isCurrentMonth && !isClosure && !ferieDesc && vacanceDates.has(date);

          const dragStyle = drag.shade(date);
          const isBoundary =
            isClosure && canEdit && (date === closure!.start_date || date === closure!.end_date);

          return (
            <div
              key={date}
              title={ferieDesc ?? (isVacance ? 'Vacances scolaires' : undefined)}
              className={cn(
                'relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center',
                !isCurrentMonth && 'opacity-25',
                isBoundary && 'cursor-col-resize',
                !isClosure && 'rounded-sm',
                dragStyle,
                !dragStyle &&
                  !isClosure &&
                  isToday &&
                  'rounded-full bg-primary font-bold text-white',
                !dragStyle && !isClosure && !isToday && ferieDesc && 'text-amber-600',
                !dragStyle &&
                  !isClosure &&
                  !isToday &&
                  isVacance &&
                  'rounded-sm bg-violet-50 text-violet-600 dark:bg-violet-950/20 dark:text-violet-400',
                !dragStyle &&
                  !isClosure &&
                  !isToday &&
                  !ferieDesc &&
                  !isVacance &&
                  'rounded-sm hover:bg-muted'
              )}
              style={isClosure && !dragStyle ? CLOSURE_HATCH_STYLE : undefined}
              onMouseDown={() => isCurrentMonth && drag.press(date)}
              onMouseEnter={() => drag.hover(date)}
            >
              <span
                className={cn(
                  'text-[0.625rem]',
                  !dragStyle && !isClosure && isToday && 'font-bold'
                )}
              >
                {dayNum}
              </span>
              {ferieDesc && !isClosure && !isToday && (
                <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-amber-500" />
              )}
              {hasEvent && !ferieDesc && (
                <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-emerald-400" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface YearViewProps {
  year: number;
  data: CalendarData;
  canEdit: boolean;
  calendarSettings?: CalendarSettings;
  onNavigate: (view: DesktopView, date: string) => void;
  onReload: () => void;
}

export function YearView({
  year,
  data,
  canEdit,
  calendarSettings,
  onNavigate,
  onReload,
}: YearViewProps) {
  const today = parisToday();
  const months = Array.from({ length: 12 }, (_, i) => i);

  const [editing, setEditing] = useState<ClosureTarget | null>(null);
  const drag = useClosureDrag({
    data,
    canEdit,
    onDay: (date) => onNavigate('day', date),
    onClosure: (closure) => setEditing({ closure }),
    onRange: (start, end) => setEditing({ start, end }),
    onReload,
  });
  const [joursFeries, setJoursFeries] = useState<Record<string, string>>({});
  const [vacanceDates, setVacanceDates] = useState<Set<string>>(new Set());

  const showHolidays = calendarSettings?.show_public_holidays ?? true;
  const showVacances = calendarSettings?.show_school_vacations ?? false;
  const vacanceZone = calendarSettings?.school_vacation_zone ?? null;

  useEffect(() => {
    if (!showHolidays) {
      setJoursFeries({});
      return;
    }
    holidaysApi
      .list(year)
      .then((list) => {
        const map: Record<string, string> = {};
        for (const { date, description } of list) map[date] = description;
        setJoursFeries(map);
      })
      .catch(() => {});
  }, [year, showHolidays]);

  useEffect(() => {
    if (!showVacances || !vacanceZone) {
      setVacanceDates(new Set());
      return;
    }
    holidaysApi
      .listSchool(year, vacanceZone)
      .then((list) => {
        const dates = new Set<string>();
        for (const { start_date, end_date } of list) {
          for (let day = start_date; day <= end_date; day = addDays(day, 1)) dates.add(day);
        }
        setVacanceDates(dates);
      })
      .catch(() => {});
  }, [year, showVacances, vacanceZone]);

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div className="grid grid-cols-3 gap-3 xl:grid-cols-4">
        {months.map((m) => (
          <MiniMonth
            key={m}
            year={year}
            month={m}
            today={today}
            data={data}
            drag={drag}
            canEdit={canEdit}
            joursFeries={joursFeries}
            vacanceDates={vacanceDates}
            onMonthClick={() => onNavigate('month', `${year}-${String(m + 1).padStart(2, '0')}-01`)}
          />
        ))}
      </div>

      <ClosureEditor
        open={editing !== null}
        closure={editing?.closure}
        prefillStart={editing?.start}
        prefillEnd={editing?.end}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onReload();
        }}
      />
    </div>
  );
}
