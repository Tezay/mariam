import { useLocation, useNavigate, NavLink } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { useTheme } from '@/contexts/ThemeProvider';
import { useSidebar } from '@/contexts/SidebarContext';
import { roleLabel } from '@/lib/roles';
import { notify } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { GlobalSearch } from './GlobalSearch';
import { NotificationBell } from './NotificationBell';
import {
  PanelLeft,
  User,
  Moon,
  Sun,
  LogOut,
  ExternalLink,
  ChevronDown,
  ArrowUpRight,
} from 'lucide-react';
import { placeName } from '@/lib/dashboard-routes';
import { publicPageUrl } from '@/lib/public-page';
import { cn } from '@/lib/utils';
import { PlaceSwitcher } from './PlaceSwitcher';

export type PageTitleMap = Array<[string, string]>;

interface TopbarProps {
  /** Longest prefixes first: the first match wins. */
  pageTitles: PageTitleMap;
  fallbackTitle: string;
  showSearch?: boolean;
  showNotifications?: boolean;
  accountPath: string;
  /** Shown before the bell. */
  extra?: React.ReactNode;
}

function usePageTitle(pageTitles: PageTitleMap, fallback: string): string {
  const { pathname } = useLocation();
  for (const [prefix, label] of pageTitles) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return label;
  }
  return fallback;
}

// A finger needs taller rows than a pointer.
const MENU_ITEM = 'gap-2.5 py-2.5 text-[0.9375rem] sidebar:gap-2 sidebar:py-1.5 sidebar:text-sm';

export function Topbar({
  pageTitles,
  fallbackTitle,
  showSearch = false,
  showNotifications = false,
  accountPath,
  extra,
}: TopbarProps) {
  const { user, logout } = useAuth();
  const place = useOptionalPlace();
  const role = place?.role;
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const { toggle } = useSidebar();
  const navigate = useNavigate();
  const title = usePageTitle(pageTitles, fallbackTitle);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      notify.error("La déconnexion n'a pas abouti. Vérifiez la connexion et réessayez.");
    }
  };

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-3">
      {/* Desktop: sidebar toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden h-8 w-8 text-muted-foreground sidebar:flex"
        onClick={toggle}
        aria-label="Masquer/afficher le menu"
      >
        <PanelLeft className="h-4 w-4" />
      </Button>

      <div className="-mr-1.5 sidebar:hidden">
        <PlaceSwitcher variant="button" />
      </div>

      {/* Page title */}
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold text-foreground">{title}</h1>
        {place && user && (
          <p className="truncate text-xs text-muted-foreground sidebar:hidden">
            {placeName(user, place.place)}
          </p>
        )}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {place?.place.kind === 'site' && (
        <a
          href={publicPageUrl(place.place.org, place.place.site)}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden items-center gap-1 text-sm font-medium text-primary hover:underline md:flex"
        >
          Voir la page étudiante
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      )}

      {/* Search - hidden on small mobile */}
      {showSearch && (
        <div className="hidden sm:flex">
          <GlobalSearch />
        </div>
      )}

      {extra}

      {showNotifications && <NotificationBell />}

      {/* User menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <User className="h-3.5 w-3.5 text-primary" />
            </div>
            <span className="hidden max-w-28 truncate text-sm md:inline">
              {user?.username || user?.email}
            </span>
            <ChevronDown className="hidden h-3 w-3 text-muted-foreground md:block" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 sidebar:w-56">
          <DropdownMenuLabel className="py-2.5 sidebar:py-1.5">
            <div>
              <p className="text-sm font-medium">{user?.username || user?.email}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{roleLabel(role)}</p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {place && (
            <DropdownMenuItem asChild>
              <a
                href={publicPageUrl(
                  place.place.org,
                  place.place.kind === 'site' ? place.place.site : undefined
                )}
                target="_blank"
                rel="noopener noreferrer"
                className={cn('cursor-pointer', MENU_ITEM)}
              >
                <ExternalLink className="h-4 w-4" />
                Voir la page publique
              </a>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <NavLink to={accountPath} className={cn('cursor-pointer', MENU_ITEM)}>
              <User className="h-4 w-4" />
              Mon compte
            </NavLink>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className={MENU_ITEM}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {isDark ? 'Mode clair' : 'Mode sombre'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleLogout}
            className={cn(MENU_ITEM, 'text-destructive focus:text-destructive')}
          >
            <LogOut className="h-4 w-4" />
            Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
