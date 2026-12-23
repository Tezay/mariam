import { NavLink } from 'react-router';
import { ArrowUpRight, HelpCircle, User } from 'lucide-react';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { HELP_URL, withHeadings } from './nav-sections';
import { PlaceSwitcher } from './PlaceSwitcher';
import type { SidebarNavItem } from './Sidebar';

const ROW =
  'flex items-center gap-3.5 rounded-lg px-2 py-3 text-[0.9375rem] text-foreground transition-colors';

function rowClass(isActive: boolean) {
  return cn(ROW, isActive ? 'bg-muted font-semibold' : 'hover:bg-muted');
}

function Row({ item, onClose }: { item: SidebarNavItem; onClose: () => void }) {
  if (item.external) {
    return (
      <a
        href={item.to}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClose}
        className={rowClass(false)}
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="flex-1">{item.label}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0" />
      </a>
    );
  }
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClose}
      className={({ isActive }) => rowClass(isActive)}
    >
      <span className="shrink-0">{item.icon}</span>
      <span className="flex-1">{item.label}</span>
      {item.badge}
    </NavLink>
  );
}

/** On a phone, what the bottom bar leaves out: the place, the other pages, help and account. */
export function MoreSheet({
  items,
  accountPath,
  open,
  onOpenChange,
}: {
  items: SidebarNavItem[];
  accountPath: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = () => onOpenChange(false);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent hideClose className="max-h-[85dvh] sidebar:hidden">
        <DrawerTitle className="sr-only">Plus</DrawerTitle>
        <nav aria-label="Plus" className="overflow-y-auto px-4 pb-6 pt-2">
          <PlaceSwitcher onChoose={close} />
          {withHeadings(items).map(({ item, heading }) => (
            <div key={item.to}>
              {heading && (
                <p className="px-2 pb-1 pt-4 text-xs font-medium text-muted-foreground">
                  {heading}
                </p>
              )}
              <Row item={item} onClose={close} />
            </div>
          ))}
          <div className="mt-2 border-t border-border pt-2">
            <a
              href={HELP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              className={rowClass(false)}
            >
              <HelpCircle className="h-5 w-5 shrink-0" />
              <span className="flex-1">Aide</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </a>
            <NavLink
              to={accountPath}
              onClick={close}
              className={({ isActive }) => rowClass(isActive)}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <User className="h-3 w-3 text-primary" />
              </span>
              Mon compte
            </NavLink>
          </div>
        </nav>
      </DrawerContent>
    </Drawer>
  );
}
