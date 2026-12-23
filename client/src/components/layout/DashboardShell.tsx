/**
 * Shell shared by every authenticated dashboard (site admin, org director).
 *
 * Navigation, breakpoints and mobile behaviour live here once so the two
 * dashboards cannot drift apart; callers only supply their nav and options.
 */
import { Suspense, useState, type ReactNode } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { Ellipsis } from 'lucide-react';
import { Sidebar, type SidebarNavItem } from '@/components/layout/Sidebar';
import { MoreSheet } from '@/components/layout/MoreSheet';
import { useScrollToHash } from '@/hooks/useScrollToHash';
import { Topbar, type PageTitleMap } from '@/components/layout/Topbar';
import { SidebarProvider, useSidebar } from '@/contexts/SidebarContext';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { placePath } from '@/lib/dashboard-routes';
import { Skeleton } from '@/components/ui/skeleton';
import { PushOffer } from '@/features/notifications/PushOffer';
import { cn } from '@/lib/utils';

export interface DashboardShellProps {
  navItems: SidebarNavItem[];
  homePath: string;
  /** The pages of the phone's bottom bar; « Plus » opens the others. */
  bottomNavPaths: string[];
  pageTitles: PageTitleMap;
  fallbackTitle: string;
  showSearch?: boolean;
  showNotifications?: boolean;
  accountPath: string;
  /** Rendered between the top bar and the page; without one, the offer of notifications. */
  banner?: ReactNode;
  /** At the bottom of the sidebar; `topbarExtra` stands in for it where the sidebar is hidden. */
  sidebarExtra?: ReactNode;
  topbarExtra?: ReactNode;
}

function ContentSkeleton() {
  return (
    <div className="space-y-4 p-4 sm:p-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

const BOTTOM_ITEM =
  'flex w-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[0.625rem] leading-tight transition-colors';

function bottomItemClass(isActive: boolean) {
  return cn(
    BOTTOM_ITEM,
    isActive
      ? 'bg-primary/10 text-primary'
      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
  );
}

function MobileBottomNav({
  items,
  moreOpen,
  onMore,
}: {
  items: SidebarNavItem[];
  moreOpen: boolean;
  onMore: () => void;
}) {
  return (
    <motion.nav
      data-tour="nav-mobile"
      className="fixed bottom-4 left-1/2 z-30 flex w-max max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-full border border-border/40 bg-background/70 p-1.5 shadow-lg shadow-black/10 backdrop-blur-xl backdrop-saturate-150 sidebar:hidden"
      // framer-motion drives the transform, so the -translate-x-1/2 centering
      // has to go through `x` or a Tailwind class would be overwritten.
      initial={{ opacity: 0, y: 12, x: '-50%' }}
      animate={{ opacity: 1, y: 0, x: '-50%' }}
      exit={{ opacity: 0, y: 12, x: '-50%' }}
      transition={{ duration: 0.2 }}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          // Fixed width: every destination gets the same target, whatever the label length.
          className={({ isActive }) => bottomItemClass(isActive && !moreOpen)}
        >
          <span className="relative">
            {item.icon}
            {item.badge && (
              <span className="absolute -right-2 -top-1.5 rounded-full ring-2 ring-background">
                {item.badge}
              </span>
            )}
          </span>
          <span className="w-full truncate text-center">{item.shortLabel ?? item.label}</span>
        </NavLink>
      ))}
      <button
        type="button"
        onClick={onMore}
        aria-expanded={moreOpen}
        className={bottomItemClass(moreOpen)}
      >
        <Ellipsis className="h-5 w-5" />
        <span>Plus</span>
      </button>
    </motion.nav>
  );
}

function DashboardShellContent({
  navItems,
  homePath,
  bottomNavPaths,
  pageTitles,
  fallbackTitle,
  showSearch,
  showNotifications,
  accountPath,
  banner,
  sidebarExtra,
  topbarExtra,
}: DashboardShellProps) {
  const { immersive } = useSidebar();
  const { pathname } = useLocation();
  const place = useOptionalPlace()?.place;
  const [moreOpen, setMoreOpen] = useState(false);
  useScrollToHash();

  const bottomNavItems = navItems.filter((item) => bottomNavPaths.includes(item.to));
  const moreItems = navItems.filter((item) => !bottomNavPaths.includes(item.to));

  return (
    <>
      <div
        className={cn(
          'flex h-dvh overflow-hidden bg-background',
          // How far the phone's floating bottom bar reaches up from the screen's edge.
          immersive
            ? '[--dashboard-bottom-inset:0rem]'
            : '[--dashboard-bottom-inset:4.75rem] sidebar:[--dashboard-bottom-inset:0rem]'
        )}
      >
        <Sidebar navItems={navItems} homePath={homePath} extra={sidebarExtra} />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar
            pageTitles={pageTitles}
            fallbackTitle={fallbackTitle}
            showSearch={showSearch}
            showNotifications={showNotifications}
            accountPath={accountPath}
            extra={topbarExtra}
          />
          {banner ?? (pathname !== accountPath && <PushOffer />)}
          <main
            className={cn(
              'relative flex-1 overflow-auto overscroll-contain',
              immersive ? 'pb-0' : 'pb-[calc(var(--dashboard-bottom-inset)+1.25rem)] sidebar:pb-0'
            )}
          >
            <Suspense fallback={<ContentSkeleton />}>
              {/* A page keeps its place's data in its state: another place starts it afresh. */}
              <Outlet key={place && placePath(place)} />
            </Suspense>
          </main>
        </div>
      </div>

      <AnimatePresence>
        {!immersive && (
          <MobileBottomNav
            items={bottomNavItems}
            moreOpen={moreOpen}
            onMore={() => setMoreOpen(true)}
          />
        )}
      </AnimatePresence>
      <MoreSheet
        items={moreItems}
        accountPath={accountPath}
        open={moreOpen}
        onOpenChange={setMoreOpen}
      />
    </>
  );
}

export function DashboardShell(props: DashboardShellProps) {
  return (
    <SidebarProvider>
      <DashboardShellContent {...props} />
    </SidebarProvider>
  );
}
