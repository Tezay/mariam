/**
 * Every date this product shows is a Paris date: the restaurants, their service
 * days and their menus all live there. The viewer's own timezone is never
 * consulted.
 *
 * This module is the only place allowed to call `new Date()` without arguments;
 * an ESLint rule enforces that.
 */
const PARIS_TZ = 'Europe/Paris';

export function parisToday(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv', { timeZone: PARIS_TZ }).format(at);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

/** 0 is Monday, as in a site's service days. */
export function weekdayOf(day: string): number {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
}

export function getMondayOf(day: string): string {
  return addDays(day, -weekdayOf(day));
}

export const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

/** First and last day of a month counted from 0, as `Date` counts them. */
export function monthBounds(year: number, month: number): [string, string] {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  return [first, addDays(first, new Date(year, month + 1, 0).getDate() - 1)];
}

/** The whole weeks, Monday first, that a month touches. */
export function monthGrid(year: number, month: number): string[] {
  const [first, last] = monthBounds(year, month);
  const end = addDays(getMondayOf(last), 6);
  const days: string[] = [];
  for (let day = getMondayOf(first); day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * Now, as a Date whose *local* getters return Paris wall-clock values.
 *
 * Use it for hour, weekday and year comparisons. The instant it represents is
 * shifted, so never send it to the API — send the formatted date instead.
 */
export function parisNow(at: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat('sv', {
    timeZone: PARIS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(at);
  return new Date(parts.replace(' ', 'T'));
}

export function parisYear(): number {
  return parisNow().getFullYear();
}

/**
 * A calendar day in words, "lundi 1er décembre": French writes the first of
 * the month as an ordinal, which Intl does not.
 */
export function longDate(day: string, { weekday = true, year = false } = {}): string {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC',
    weekday: weekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: year ? 'numeric' : undefined,
  }).formatToParts(new Date(`${day}T12:00:00Z`));
  return parts.map((p) => (p.type === 'day' && p.value === '1' ? '1er' : p.value)).join('');
}

/** "le mardi 13 octobre", or "du mardi 13 octobre au jeudi 15 octobre". */
export function longRange(start: string, end: string, options?: { weekday?: boolean }): string {
  if (start === end) return `le ${longDate(start, options)}`;
  return `du ${longDate(start, options)} au ${longDate(end, options)}`;
}

/** The Paris day, and hour if asked for, of an instant. */
export function formatParisDate(
  value: string | Date,
  options: Omit<Intl.DateTimeFormatOptions, 'timeZone'>
): string {
  return new Date(value).toLocaleString('fr-FR', { ...options, timeZone: PARIS_TZ });
}

export function formatParisTime(value: Date): string {
  return value.toLocaleTimeString('fr-FR', {
    timeZone: PARIS_TZ,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * A true point in time, for durations and "last updated" stamps.
 *
 * Distinct from parisNow(): this one is the real instant and must not be used
 * to read a calendar day or an hour.
 */
export function nowInstant(): Date {
  return new Date();
}
