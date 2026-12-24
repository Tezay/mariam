/**
 * Views of the API's resources, built by publicMenuData(). An item may be a substitute the
 * view assembles itself, hence its optional fields.
 */
import type { Menu } from '@/lib/api/menus';
import type { Closure } from '@/lib/api/closures';
import type { DatedNews, News } from '@/lib/api/news';
import type { Site } from '@/lib/api/sites';
import type { components } from '@/lib/api/schema.gen';

type Schemas = components['schemas'];
type PublicDish = Schemas['PublicDish'];

export interface MenuItemData {
  id?: number;
  dish?: PublicDish;
  is_out_of_stock?: boolean;
  out_of_stock_at?: string | null;
}

export interface CategorySubstitutionData {
  dish: PublicDish;
  order: number;
}

export interface DisplayCategory {
  id: number;
  label: string;
  is_highlighted: boolean;
  order: number;
  color_key?: string | null;
  items?: MenuItemData[];
  subcategories?: DisplayCategory[];
}

export interface DayMenu {
  by_category: DisplayCategory[];
  chef_note?: string | null;
  substitutions?: Record<string, CategorySubstitutionData[]>;
}

export interface MenuDay {
  date: string;
  /** Null on a day the site is closed, whatever was published. */
  menu: DayMenu | null;
}

export interface PublicMenuData {
  today: MenuDay;
  tomorrow: MenuDay;
  day: MenuDay;
  todayEvent: DatedNews | null;
  upcomingEvents: DatedNews[];
  activeClosure: Closure | null;
  upcomingClosures: Closure[];
}

export interface SitePage {
  site: Site;
  menus: Menu[];
  news: News[];
  closures: Closure[];
}
