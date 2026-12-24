import type { Closure } from '@/lib/api/closures';
import type { Site } from '@/lib/api/sites';
import { addDays, weekdayOf } from '@/lib/date-utils';
import { capitalized } from '@/lib/utils';

const STRIP_SIZE = 4;

/** A site without service days set serves every day, as its status reads. */
export function isServed(day: string, serviceDays: number[]): boolean {
  return serviceDays.length === 0 || serviceDays.includes(weekdayOf(day));
}

export function closureOn(day: string, closures: Closure[]): Closure | null {
  return closures.find(({ start_date, end_date }) => start_date <= day && day <= end_date) ?? null;
}

export function openDays(
  window: Site['menu_window'],
  serviceDays: number[],
  closures: Closure[]
): string[] {
  const days: string[] = [];
  for (let day = window.from; day <= window.to; day = addDays(day, 1)) {
    if (isServed(day, serviceDays) && !closureOn(day, closures)) days.push(day);
  }
  return days;
}

/** The first day of service after `day`; null for a site closed all year. */
export function nextServiceDay(
  day: string,
  serviceDays: number[],
  closures: Closure[]
): string | null {
  return (
    openDays({ from: addDays(day, 1), to: addDays(day, 366) }, serviceDays, closures)[0] ?? null
  );
}

export function dayHref(day: string, today: string): string {
  return day === today ? '.' : `?date=${day}`;
}

export interface DayStrip {
  days: string[];
  previous: string | null;
  next: string | null;
}

/** Four days from today, or from the chosen day when it lies further; today stays in the
 * strip even closed, for its message. */
export function dayStrip(open: string[], today: string, selected: string): DayStrip {
  const fromToday = [today, ...open.filter((day) => day > today)].slice(0, STRIP_SIZE);
  const days = fromToday.includes(selected)
    ? fromToday
    : [selected, ...open.filter((day) => day > selected)].slice(0, STRIP_SIZE);
  const first = days[0];
  const last = days[days.length - 1];
  const before = open.filter((day) => day < first);
  return {
    days,
    previous: before[before.length - 1] ?? null,
    next: open.find((day) => day > last) ?? null,
  };
}

export interface DayRange {
  from: string;
  to: string;
}

// Most visitors read the loaded day only: the strip is read once they pick another.
export function menuRange(date: string, loaded: DayRange, strip: DayStrip): DayRange {
  if (date === loaded.from) return loaded;
  return { from: strip.days[0], to: strip.days[strip.days.length - 1] };
}

// The page reads the days it lacks itself: no loader runs again for a change of day.
export function onlyTheDayChanged(current: URL, next: URL): boolean {
  const others = (url: URL) => {
    const params = new URLSearchParams(url.search);
    params.delete('date');
    params.sort();
    return params.toString();
  };
  return current.pathname === next.pathname && others(current) === others(next);
}

const NAME = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const WEEKDAY_SHORT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });

export interface DayLabel {
  name: string;
  /** Under the name, on a phone. */
  date: string;
  /** Alone, on a wide screen. */
  compact: string;
}

export function dayLabel(day: string, today: string): DayLabel {
  const at = new Date(`${day}T12:00:00Z`);
  const date = SHORT.format(at);
  const weekdayShort = WEEKDAY_SHORT.format(at);
  if (day === today)
    return { name: "Aujourd'hui", date: `${weekdayShort} ${date}`, compact: "Aujourd'hui" };
  if (day === addDays(today, 1))
    return { name: 'Demain', date: `${weekdayShort} ${date}`, compact: 'Demain' };
  return {
    name: capitalized(NAME.format(at)),
    date,
    compact: `${capitalized(weekdayShort)} ${at.getUTCDate()}`,
  };
}
