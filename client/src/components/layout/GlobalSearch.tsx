import { useState, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import {
  Search,
  BookOpen,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ChartColumn,
  ChefHat,
  Newspaper,
  PackageX,
  Settings,
  UserPlus,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Spinner } from '@/components/ui/spinner';
import { dishesApi } from '@/lib/api/dishes';
import { newsApi } from '@/lib/api/news';
import { closuresApi } from '@/lib/api/closures';
import { useDebounce } from '@/hooks/useDebounce';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { sitePath } from '@/lib/dashboard-routes';
import { parisNow } from '@/lib/date-utils';
import { fuzzyMatches } from '@/lib/fuzzy';
import { SETTINGS_SECTIONS } from '@/lib/settings-sections';
import type { SiteTodo } from '@/lib/api/sites';
import { useSiteTodo } from '@/features/setup/useSiteTodo';

interface Entry {
  label: string;
  to: string;
  icon: ReactNode;
  sub?: string;
}

interface Found {
  dates: Entry[];
  closures: Entry[];
  dishes: Entry[];
  news: Entry[];
}

const NOTHING: Found = { dates: [], closures: [], dishes: [], news: [] };

const DAY_FR: Record<string, number> = {
  lundi: 1,
  mardi: 2,
  mercredi: 3,
  jeudi: 4,
  vendredi: 5,
  samedi: 6,
  dimanche: 0,
};
const MONTH_FR: Record<string, number> = {
  janvier: 0,
  février: 1,
  mars: 2,
  avril: 3,
  mai: 4,
  juin: 5,
  juillet: 6,
  août: 7,
  septembre: 8,
  octobre: 9,
  novembre: 10,
  décembre: 11,
};

function toYMD(d: Date): string {
  return d.toISOString().split('T')[0];
}

function parseDateFR(q: string): string | null {
  const low = q.trim().toLowerCase();
  const today = parisNow();

  if (low === "aujourd'hui" || low === 'auj') return toYMD(today);

  if (low === 'demain') {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return toYMD(d);
  }

  if (DAY_FR[low] !== undefined) {
    const target = DAY_FR[low];
    const d = new Date(today);
    const diff = (target - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + diff);
    return toYMD(d);
  }

  // "23 juin" or "23 juin 2026"
  const m = low.match(/^(\d{1,2})\s+([a-zé]+)(?:\s+(\d{4}))?$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = MONTH_FR[m[2]];
    const year = m[3] ? parseInt(m[3], 10) : today.getFullYear();
    if (month !== undefined && day >= 1 && day <= 31) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime())) return toYMD(d);
    }
  }

  return null;
}

function nextMenuEntry(base: string, next: SiteTodo['next_service']): Entry[] {
  if (!next) return [];
  const sub = new Date(`${next.date}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const day = `${base}/calendar?date=${next.date}`;
  if (next.status === 'missing') {
    return [
      { label: 'Préparer le prochain menu', sub, to: `${day}&compose=1`, icon: <CalendarPlus /> },
    ];
  }
  const label = next.status === 'draft' ? 'Terminer le prochain menu' : 'Voir le prochain menu';
  return [{ label, sub, to: day, icon: <CalendarPlus /> }];
}

function siteEntries(base: string, isAdmin: boolean, next: SiteTodo['next_service']) {
  const actions: Entry[] = [
    ...nextMenuEntry(base, next),
    { label: 'Signaler une rupture', to: `${base}/service`, icon: <PackageX /> },
    { label: 'Nouvelle actualité', to: `${base}/news/new`, icon: <Newspaper /> },
    { label: 'Ajouter une fermeture', to: `${base}/closures`, icon: <CalendarOff /> },
    ...(isAdmin
      ? [{ label: "Inviter quelqu'un", to: `${base}/settings/team`, icon: <UserPlus /> }]
      : []),
  ];
  const pages: Entry[] = [
    { label: 'Calendrier', to: `${base}/calendar`, icon: <CalendarDays /> },
    { label: 'Service', to: `${base}/service`, icon: <ChefHat /> },
    { label: 'Catalogue', to: `${base}/catalogue`, icon: <BookOpen /> },
    { label: 'Actualités', to: `${base}/news`, icon: <Newspaper /> },
    { label: 'Statistiques et avis', to: `${base}/stats`, icon: <ChartColumn /> },
    { label: 'Fermetures', to: `${base}/closures`, icon: <CalendarOff /> },
    ...(isAdmin
      ? SETTINGS_SECTIONS.map((section) => ({
          label: section.label,
          sub: 'Réglages',
          to: `${base}/settings/${section.path}`,
          icon: <Settings />,
        }))
      : []),
  ];
  return { actions, pages };
}

/** Finds a dish, a piece of news, a closure or a day, and runs the usual actions. ⌘K opens it. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found>(NOTHING);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const site = useOptionalSiteRef();
  const next = useSiteTodo(site).data?.next_service ?? null;
  const isAdmin = useOptionalPlace()?.role === 'admin';
  const debouncedQuery = useDebounce(query, 300);
  const base = site ? sitePath(site) : null;

  const { actions, pages } = useMemo(
    () => (base ? siteEntries(base, isAdmin, next) : { actions: [], pages: [] }),
    [base, isAdmin, next]
  );

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener('keydown', toggle);
    return () => document.removeEventListener('keydown', toggle);
  }, []);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!site || !base || q.length < 2) {
      setFound(NOTHING);
      return;
    }
    let live = true;
    setLoading(true);
    const date = parseDateFR(q);
    Promise.allSettled([
      dishesApi.list(site, { q, per_page: 5 }),
      newsApi.list(site, { per_page: 200 }),
      closuresApi.list(site),
    ]).then(([dishes, news, closures]) => {
      if (!live) return;
      setFound({
        dates: date
          ? [{ label: q, sub: date, to: `${base}/calendar?date=${date}`, icon: <CalendarDays /> }]
          : [],
        closures:
          closures.status === 'fulfilled'
            ? closures.value
                .filter((c) => fuzzyMatches(`${c.reason ?? ''} ${c.description ?? ''}`, q))
                .slice(0, 4)
                .map((c) => ({
                  label: c.reason || 'Fermeture',
                  sub: c.start_date,
                  to: `${base}/calendar?date=${c.start_date}`,
                  icon: <CalendarOff />,
                }))
            : [],
        dishes:
          dishes.status === 'fulfilled'
            ? dishes.value.items.map((d) => ({
                label: d.name,
                to: `${base}/catalogue/${d.id}`,
                icon: <BookOpen />,
              }))
            : [],
        news:
          news.status === 'fulfilled'
            ? news.value.items
                .filter((e) => fuzzyMatches(e.title, q))
                .slice(0, 3)
                .map((e) => ({
                  label: e.title,
                  sub: e.date ?? undefined,
                  to: `${base}/news/${e.id}/edit`,
                  icon: <Newspaper />,
                }))
            : [],
      });
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [debouncedQuery, site, base]);

  const q = query.trim();
  const matching = (entries: Entry[]) =>
    q ? entries.filter((entry) => fuzzyMatches(`${entry.label} ${entry.sub ?? ''}`, q)) : entries;
  const groups: [string, Entry[]][] = [
    ['Actions', matching(actions)],
    ['Aller à', q ? matching(pages) : []],
    ['Date', found.dates],
    ['Catalogue', found.dishes],
    ['Actualités', found.news],
    ['Fermetures', found.closures],
  ];

  const choose = (to: string) => {
    setOpen(false);
    setQuery('');
    navigate(to);
  };

  return (
    <>
      <button
        type="button"
        data-tour="search"
        onClick={() => setOpen(true)}
        className="flex h-8 w-48 items-center gap-2 rounded-xl border border-input bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted md:w-72"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="flex-1 truncate text-left">Rechercher…</span>
        <kbd className="hidden rounded border border-border bg-muted px-1.5 text-[11px] font-medium md:inline">
          ⌘K
        </kbd>
      </button>

      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setQuery('');
        }}
      >
        <DialogContent className="top-[20%] translate-y-0 overflow-hidden p-0 shadow-lg">
          <DialogTitle className="sr-only">Rechercher ou lancer une action</DialogTitle>
          <Command
            shouldFilter={false}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4 [&_[cmdk-item]_svg]:text-muted-foreground"
          >
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Un plat, une actualité, « demain », « 12 janvier »…"
            />
            <CommandList>
              {loading && (
                <div className="flex justify-center py-3">
                  <Spinner className="size-4 text-primary" />
                </div>
              )}
              {!loading && <CommandEmpty>Aucun résultat pour « {q} ».</CommandEmpty>}
              {groups
                .filter(([, entries]) => entries.length > 0)
                .map(([heading, entries]) => (
                  <CommandGroup key={heading} heading={heading}>
                    {entries.map((entry) => (
                      <CommandItem
                        key={`${heading}-${entry.to}-${entry.label}`}
                        value={`${heading}-${entry.to}-${entry.label}`}
                        onSelect={() => choose(entry.to)}
                        className="gap-2.5"
                      >
                        {entry.icon}
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        {entry.sub && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {entry.sub}
                          </span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
