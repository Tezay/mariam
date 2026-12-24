import { addDays } from '@/lib/date-utils';
import { isDated } from '@/lib/api/news';
import type { MenuDay, PublicMenuData, SitePage } from './menu-types';
import { closureOn } from './site/days';

const UPCOMING_EVENTS = 4;

/** `today` is the Paris date of the moment; `date` is the day a visitor chose. */
export function publicMenuData(
  { menus, news, closures }: Omit<SitePage, 'site'>,
  today: string,
  date = today
): PublicMenuData {
  const dayOf = (day: string): MenuDay => {
    const menu = menus.find((candidate) => candidate.date === day);
    if (!menu || closureOn(day, closures)) return { date: day, menu: null };
    const { categories: by_category, chef_note, substitutions } = menu;
    return { date: day, menu: { by_category, chef_note, substitutions } };
  };
  const dated = news.filter(isDated);
  return {
    today: dayOf(today),
    tomorrow: dayOf(addDays(today, 1)),
    day: dayOf(date),
    todayEvent: dated.find((event) => event.date === today) ?? null,
    upcomingEvents: dated.filter((event) => event.date > today).slice(0, UPCOMING_EVENTS),
    activeClosure: closureOn(today, closures),
    upcomingClosures: closures.filter((closure) => closure.start_date > today),
  };
}
