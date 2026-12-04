import type { SidebarNavItem } from './Sidebar';

export const HELP_URL = 'https://mariam.app/docs/';

export function withHeadings(items: SidebarNavItem[]) {
  return items.map((item, index) => ({
    item,
    heading: item.section && item.section !== items[index - 1]?.section ? item.section : undefined,
  }));
}
