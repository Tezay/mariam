import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTH_NAMES, monthBounds, monthGrid, parisToday } from '@/lib/date-utils';
import { cn } from '@/lib/utils';

const FR_DAYS_MINI = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

interface MultiDatePickerProps {
  selected: Set<string>;
  onChange: (dates: Set<string>) => void;
}

export function MultiDatePicker({ selected, onChange }: MultiDatePickerProps) {
  const today = parisToday();
  const d = new Date(today + 'T12:00:00');
  const [year, setYear] = useState(d.getFullYear());
  const [month, setMonth] = useState(d.getMonth());

  const [firstDay, lastDay] = monthBounds(year, month);

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else setMonth((m) => m + 1);
  };

  const toggle = (date: string) => {
    const next = new Set(selected);
    if (next.has(date)) next.delete(date);
    else next.add(date);
    onChange(next);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Mois précédent"
          className="rounded-lg p-1 hover:bg-muted"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold">
          {MONTH_NAMES[month]} {year}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          aria-label="Mois suivant"
          className="rounded-lg p-1 hover:bg-muted"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7">
        {FR_DAYS_MINI.map((dl, i) => (
          <div key={i} className="text-center text-[0.625rem] font-medium text-muted-foreground">
            {dl}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {monthGrid(year, month).map((date) => {
          const isCurrentMonth = date >= firstDay && date <= lastDay;
          const isSelected = selected.has(date);
          const dayNum = parseInt(date.split('-')[2], 10);
          return (
            <button
              key={date}
              type="button"
              aria-pressed={isSelected}
              disabled={!isCurrentMonth}
              onClick={() => toggle(date)}
              className={cn(
                'aspect-square w-full rounded-md text-[0.6875rem] font-medium transition-colors',
                !isCurrentMonth && 'pointer-events-none opacity-20',
                isSelected && 'bg-primary text-white',
                !isSelected && isCurrentMonth && 'hover:bg-muted'
              )}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </div>
  );
}
