import type { News } from '@/lib/api/news';
import { longDate, parisToday } from '@/lib/date-utils';
import { capitalized } from '@/lib/utils';

export function newsLabel(item: News, today: string): string {
  let when = '';
  if (item.date) {
    when = item.date === today ? "Aujourd'hui" : capitalized(longDate(item.date));
  } else if (item.published_at) {
    const day = parisToday(new Date(item.published_at));
    when = `Publiée le ${longDate(day, { weekday: false })}`;
  }
  return [item.pinned && 'À la une', when].filter(Boolean).join(' · ');
}
