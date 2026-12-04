import { motion } from 'framer-motion';
import { NavLink, useMatch, useResolvedPath } from 'react-router';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Logo } from '@/components/Logo';
import { useSidebar } from '@/contexts/SidebarContext';
import { cn } from '@/lib/utils';
import { PlaceSwitcher } from './PlaceSwitcher';
import { HELP_URL, withHeadings } from './nav-sections';
import { ExternalLink, HelpCircle } from 'lucide-react';

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  end?: boolean;
  /** Shorter label for the floating mobile nav, where width is tight. */
  shortLabel?: string;
  /** The group it is listed under; items of one group must follow each other. */
  section?: string;
  /** Listed at the bottom of the sidebar, with the help. */
  footer?: boolean;
  /** Listed only in the « Plus » sheet of a phone. */
  moreOnly?: boolean;
  external?: boolean;
}

// Must match the `sidebar` screen of tailwind.config.js.
export const SIDEBAR_SCREEN = '(min-width: 1024px)';

interface SidebarProps {
  navItems: SidebarNavItem[];
  homePath?: string;
  /** Shown above the footer items. */
  extra?: React.ReactNode;
}

function navLinkClass(isActive: boolean): string {
  return isActive
    ? 'bg-muted font-semibold text-foreground'
    : 'text-muted-foreground hover:bg-muted hover:text-foreground';
}

/** Out of the layout once collapsed, so the icon sits in the middle, still read aloud. */
function ItemLabel({ isCollapsed, children }: { isCollapsed: boolean; children: React.ReactNode }) {
  return (
    <motion.span
      animate={{ opacity: isCollapsed ? 0 : 1 }}
      transition={{ duration: 0.1 }}
      className={cn('truncate whitespace-nowrap', isCollapsed ? 'sr-only' : 'flex-1')}
    >
      {children}
    </motion.span>
  );
}

function SidebarItem({ item, isCollapsed }: { item: SidebarNavItem; isCollapsed: boolean }) {
  // The tooltip's Slot would turn a className callback into a string: the match
  // is read here, and the link gets a plain class.
  const isActive = useMatch({ path: useResolvedPath(item.to).pathname, end: item.end ?? false });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <NavLink
          to={item.to}
          end={item.end}
          className={cn(
            'relative flex select-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
            isCollapsed && 'justify-center px-2',
            navLinkClass(isActive !== null)
          )}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center">{item.icon}</span>
          <ItemLabel isCollapsed={isCollapsed}>{item.label}</ItemLabel>
          {!isCollapsed && item.badge && <span className="shrink-0">{item.badge}</span>}
          {isCollapsed && item.badge && (
            <span className="absolute right-1 top-1 rounded-full ring-2 ring-card">
              {item.badge}
            </span>
          )}
        </NavLink>
      </TooltipTrigger>
      {isCollapsed && (
        <TooltipContent side="right" sideOffset={8}>
          {item.label}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

export function Sidebar({ navItems, homePath = '/admin', extra }: SidebarProps) {
  const { isCollapsed } = useSidebar();
  const listed = navItems.filter((item) => !item.moreOnly);

  return (
    <motion.aside
      animate={{ width: isCollapsed ? 56 : 224 }}
      transition={{ duration: 0.2, ease: 'easeInOut' }}
      className="hidden h-screen shrink-0 flex-col overflow-hidden border-r border-border bg-card sidebar:flex"
    >
      <div className="relative h-14 shrink-0 overflow-hidden border-b border-border">
        <NavLink to={homePath} aria-label="Accueil" className="absolute inset-0">
          <motion.img
            src="/favicon.svg"
            alt="Mariam"
            animate={{ opacity: isCollapsed ? 1 : 0 }}
            transition={{ duration: 0.15 }}
            className="absolute left-3 top-1/2 h-7 w-7 -translate-y-1/2"
          />
          <motion.div
            animate={{ opacity: isCollapsed ? 0 : 1 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Logo className="h-8 w-auto" />
          </motion.div>
        </NavLink>
      </div>

      <TooltipProvider delayDuration={300}>
        <div className={cn('shrink-0 px-2 pt-2', isCollapsed && 'px-1')}>
          <PlaceSwitcher variant={isCollapsed ? 'collapsed' : 'full'} />
        </div>

        <nav data-tour="nav" className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden p-2">
          {withHeadings(listed.filter((item) => !item.footer)).map(({ item, heading }) => (
            <div key={item.to}>
              {heading &&
                (isCollapsed ? (
                  <div className="mx-2 my-2 border-t border-border" />
                ) : (
                  <p className="px-3 pb-1 pt-4 text-xs font-medium text-muted-foreground">
                    {heading}
                  </p>
                ))}
              <SidebarItem item={item} isCollapsed={isCollapsed} />
            </div>
          ))}
        </nav>

        {extra && <div className={cn('shrink-0 p-2', isCollapsed && 'px-1')}>{extra}</div>}

        <div className="shrink-0 space-y-0.5 border-t border-border p-2">
          {listed
            .filter((item) => item.footer)
            .map((item) => (
              <SidebarItem key={item.to} item={item} isCollapsed={isCollapsed} />
            ))}
          <Tooltip>
            <TooltipTrigger asChild>
              <a
                href={HELP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  isCollapsed && 'justify-center px-2',
                  navLinkClass(false)
                )}
              >
                <HelpCircle className="h-5 w-5 shrink-0" />
                <ItemLabel isCollapsed={isCollapsed}>
                  <span className="flex items-center gap-1.5">
                    Aide
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </span>
                </ItemLabel>
              </a>
            </TooltipTrigger>
            {isCollapsed && (
              <TooltipContent side="right" sideOffset={8}>
                Aide
              </TooltipContent>
            )}
          </Tooltip>
        </div>
      </TooltipProvider>
    </motion.aside>
  );
}
