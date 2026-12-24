import { useState } from 'react';
import { CalendarOff, Pencil } from 'lucide-react';
import type { News } from '@/lib/api/news';
import type { MenuCategory } from '@/lib/api/categories';
import { addDays, getMondayOf, longDate, parisToday, weekdayOf } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AdminDayDisplay } from './day/AdminDayDisplay';
import type { CalendarData } from './useCalendarData';
import type { Closure } from '@/lib/api/closures';
import { CLOSURE_HATCH_STYLE } from './closure/closureStyle';
import { ClosureEditor } from './closure/ClosureEditor';

const FR_DAYS_SHORT = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
const FR_DAYS_LONG = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function formatClosureRange(start: string, end: string): string {
  const [from, to] = [start, end].map((day) => longDate(day, { weekday: false }));
  return start === end ? `Le ${from}` : `Du ${from} au ${to}`;
}

interface ClosureScreenProps {
  closure: Closure;
  canEdit: boolean;
  onReload: () => void;
}

function ClosureScreen({ closure, canEdit, onReload }: ClosureScreenProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center"
      style={CLOSURE_HATCH_STYLE}
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-card/80 shadow-sm">
        <CalendarOff className="h-10 w-10 text-muted-foreground/60" />
      </div>
      <div className="max-w-sm space-y-1 rounded-2xl bg-card/80 px-6 py-4 shadow-sm">
        <p className="text-base font-bold text-foreground">Fermeture exceptionnelle</p>
        {closure.reason && <p className="text-sm text-muted-foreground">{closure.reason}</p>}
        {closure.description && (
          <p className="text-xs text-muted-foreground">{closure.description}</p>
        )}
        <p className="pt-1 text-xs text-muted-foreground/70">
          {formatClosureRange(closure.start_date, closure.end_date)}
        </p>
      </div>
      {canEdit && (
        <Button
          variant="outline"
          onClick={() => setEditorOpen(true)}
          className="gap-2 rounded-xl bg-card"
        >
          <Pencil className="h-4 w-4" />
          Modifier la fermeture
        </Button>
      )}
      <ClosureEditor
        open={editorOpen}
        closure={closure}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          setEditorOpen(false);
          onReload();
        }}
      />
    </div>
  );
}

function DayDot({ dayData }: { dayData?: CalendarData[string] }) {
  const hasClosure = !!dayData?.closure;
  const hasMenu = !!dayData?.menu;
  const hasEvent = (dayData?.events?.length ?? 0) > 0;
  if (!hasClosure && !hasMenu && !hasEvent) return null;
  return (
    <div className="mt-0.5 flex justify-center gap-0.5">
      {hasClosure && <span className="h-1 w-1 rounded-full bg-gray-400" />}
      {hasEvent && <span className="h-1 w-1 rounded-full bg-emerald-400" />}
      {hasMenu && <span className="h-1 w-1 rounded-full bg-[#093EAA]" />}
    </div>
  );
}

interface DayViewProps {
  selectedDate: string;
  data: CalendarData;
  canEdit: boolean;
  serviceDays: number[];
  categories: MenuCategory[];
  onDateChange: (date: string) => void;
  onReload: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onEditEvent?: (event: News) => void;
  onStartOnboarding?: (date: string) => void;
}

export function DayView({
  selectedDate,
  data,
  canEdit,
  serviceDays,
  categories,
  onDateChange,
  onReload,
  onDirtyChange,
  onEditEvent,
  onStartOnboarding,
}: DayViewProps) {
  const today = parisToday();
  const monday = getMondayOf(selectedDate);
  const currentWeekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((date) =>
    serviceDays.includes(weekdayOf(date))
  );

  const dayData = data[selectedDate];
  const closure = dayData?.closure ?? null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-border bg-card px-2 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDateChange(addDays(selectedDate, -7))}
            className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
            aria-label="Semaine précédente"
          >
            ‹
          </button>

          <div className="relative flex flex-1 p-0.5">
            {(() => {
              const selectedIdx = currentWeekDays.indexOf(selectedDate);
              const isSelectedClosure = !!data[selectedDate]?.closure;
              const n = currentWeekDays.length;
              if (selectedIdx < 0 || isSelectedClosure || n === 0) return null;
              return (
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-0.5 top-0.5 rounded-xl bg-primary/10"
                  style={{
                    width: `calc(${100 / n}% - 1px)`,
                    left: '1px',
                    transform: `translateX(calc(${selectedIdx} * 100% + ${selectedIdx}px))`,
                    transition: 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                />
              );
            })()}
            {currentWeekDays.map((date) => {
              const dayNum = parseInt(date.split('-')[2], 10);
              const mariamDay = weekdayOf(date);
              const isToday = date === today;
              const isSelected = date === selectedDate;
              const isClosure = !!data[date]?.closure;

              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={longDate(date)}
                  onClick={() => onDateChange(date)}
                  className={cn(
                    'relative z-10 flex flex-1 flex-col items-center rounded-xl py-1.5 transition-colors',
                    isClosure && !isSelected && 'opacity-70',
                    isClosure && isSelected && 'ring-2 ring-inset ring-border',
                    !isClosure && isSelected && 'ring-2 ring-inset ring-primary',
                    !isClosure && !isSelected && 'hover:bg-muted'
                  )}
                  style={isClosure ? CLOSURE_HATCH_STYLE : undefined}
                >
                  <span
                    className={cn(
                      'text-[0.625rem] font-semibold uppercase md:hidden',
                      isClosure ? 'text-foreground/50' : 'text-muted-foreground'
                    )}
                  >
                    {FR_DAYS_SHORT[mariamDay]}
                  </span>
                  <span
                    className={cn(
                      'hidden text-xs font-semibold capitalize md:block',
                      isClosure ? 'text-foreground/50' : 'text-muted-foreground'
                    )}
                  >
                    {FR_DAYS_LONG[mariamDay]}
                  </span>

                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold',
                      isClosure ? 'text-foreground/50' : '',
                      isToday && !isSelected && !isClosure && 'bg-primary text-white',
                      isSelected && !isClosure && 'text-primary',
                      !isToday && !isSelected && !isClosure && 'text-foreground'
                    )}
                  >
                    {dayNum}
                  </span>

                  <DayDot dayData={data[date]} />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onDateChange(addDays(selectedDate, 7))}
            className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
            aria-label="Semaine suivante"
          >
            ›
          </button>
        </div>
      </div>

      {closure ? (
        <ClosureScreen closure={closure} canEdit={canEdit} onReload={onReload} />
      ) : (
        <div
          key={selectedDate}
          className="flex flex-1 flex-col overflow-hidden duration-150 animate-in fade-in"
        >
          <AdminDayDisplay
            date={selectedDate}
            menu={dayData?.menu ?? null}
            canEdit={canEdit}
            categories={categories}
            events={dayData?.events ?? []}
            onEditEvent={onEditEvent}
            onReload={onReload}
            onDirtyChange={onDirtyChange}
            onStartOnboarding={onStartOnboarding}
          />
        </div>
      )}
    </div>
  );
}
