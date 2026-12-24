import { addDays, MONTH_NAMES, parisToday, parisYear, weekdayOf } from './date-utils';
import { normalize } from './fuzzy';

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const MONTHS = MONTH_NAMES.map(normalize);

/** The day typed as « demain », « jeudi » (the next one) or « 1er août 2027 », null otherwise. */
export function parseFrenchDay(text: string): string | null {
  const typed = normalize(text);
  const today = parisToday();

  if (typed === "aujourd'hui" || typed === 'aujourd’hui' || typed === 'auj') return today;
  if (typed === 'demain') return addDays(today, 1);

  const weekday = WEEKDAYS.indexOf(typed);
  if (weekday !== -1) return addDays(today, (weekday - weekdayOf(today) + 7) % 7 || 7);

  const [, day, monthName, year] =
    typed.match(/^(\d{1,2})(?:er)?\s+([a-z]+)(?:\s+(\d{4}))?$/) ?? [];
  const month = MONTHS.indexOf(monthName);
  if (month === -1) return null;
  const date = new Date(Date.UTC(Number(year ?? parisYear()), month, Number(day)));
  // The 31st of February would be a day of March.
  return date.getUTCMonth() === month ? date.toISOString().slice(0, 10) : null;
}
