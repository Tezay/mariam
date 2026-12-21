import { addDays, longDate } from '@/lib/date-utils';

/** A Paris day as the members page words it, `today` being a Paris day too. */
export function lastActivity(day: string | null, today: string): string {
  if (!day) return 'Jamais';
  if (day === today) return "Aujourd'hui";
  if (day === addDays(today, -1)) return 'Hier';
  return longDate(day, { weekday: false, year: day.slice(0, 4) !== today.slice(0, 4) });
}
