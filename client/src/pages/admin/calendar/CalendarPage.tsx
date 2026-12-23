import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { addDays, longDate, parisToday } from '@/lib/date-utils';
import { categoriesApi } from '@/lib/api/categories';
import type { Closure } from '@/lib/api/closures';
import { News } from '@/lib/api/news';
import type { MenuCategory } from '@/lib/api/categories';
import { sitesApi, type CalendarSettings } from '@/lib/api/sites';
import { useSiteRef, useSitePage } from '@/contexts/SiteContext';
import { InlineError } from '@/components/InlineError';
import { getErrorType } from '@/lib/api/errors';
import { CalendarToolbar, DesktopView, MobileView } from './CalendarToolbar';
import { MenuOnboardingWizard } from './day/onboarding/MenuOnboardingWizard';
import { WeekView } from './WeekView';
import { MonthView } from './MonthView';
import { DayView } from './DayView';
import { useCalendarData } from './useCalendarData';
import { ClosureEditor } from './closure/ClosureEditor';
import { YearView } from './views/YearView';
import { DayViewSkeleton, MonthViewSkeleton, WeekViewSkeleton } from './CalendarSkeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

function getMondayOfWeek(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  const back = (day + 6) % 7;
  return addDays(dateStr, -back);
}

function getMonthRange(year: number, month: number): [string, string] {
  const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const end = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  return [start, end];
}

function getYearRange(year: number): [string, string] {
  return [`${year}-01-01`, `${year}-12-31`];
}

const FR_MONTHS_SHORT = [
  'Jan',
  'Fév',
  'Mar',
  'Avr',
  'Mai',
  'Jun',
  'Jul',
  'Aoû',
  'Sep',
  'Oct',
  'Nov',
  'Déc',
];
const FR_MONTHS_LONG = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function formatWeekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const m = new Date(monday + 'T12:00:00');
  const s = new Date(sunday + 'T12:00:00');
  if (m.getMonth() === s.getMonth()) {
    return `${m.getDate()} – ${s.getDate()} ${FR_MONTHS_LONG[m.getMonth()]} ${m.getFullYear()}`;
  }
  return `${m.getDate()} ${FR_MONTHS_SHORT[m.getMonth()]} – ${s.getDate()} ${FR_MONTHS_SHORT[s.getMonth()]} ${s.getFullYear()}`;
}

// Two short lines on a phone: the unbreakable characters choose where they part.
function formatPhoneWeekLabel(monday: string): string {
  const [m, s] = [monday, addDays(monday, 6)].map((date) => new Date(date + 'T12:00:00'));
  const [from, to] = [m, s].map((day) => FR_MONTHS_SHORT[day.getMonth()]);
  return from === to
    ? `${m.getDate()}–\u2060${s.getDate()} ${to}`
    : `${m.getDate()}\u00a0${from}\u00a0– ${s.getDate()}\u00a0${to}`;
}

function formatMonthLabel(year: number, month: number): string {
  return `${FR_MONTHS_LONG[month]} ${year}`;
}

export function CalendarPage() {
  const site = useSiteRef();
  const role = useOptionalPlace()?.role;
  const navigate = useNavigate();
  const sitePage = useSitePage();
  const canEdit = role === 'admin' || role === 'editor';
  const today = parisToday();

  const todayYear = new Date(today + 'T12:00:00').getFullYear();
  const navMinDate = `${todayYear - 5}-01-01`;
  const navMaxDate = `${todayYear + 2}-12-31`;

  const [desktopView, setDesktopView] = useState<DesktopView>('week');
  const [mobileView, setMobileView] = useState<MobileView>('day');
  const [centerDate, setCenterDate] = useState(today);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  // The menu creation lays out its steps from the categories.
  const [categoriesReady, setCategoriesReady] = useState(false);
  useEffect(() => {
    categoriesApi
      .list(site)
      .then((cats) => {
        const flat: MenuCategory[] = [];
        for (const cat of cats) {
          flat.push(cat);
          for (const sub of cat.subcategories ?? []) flat.push(sub);
        }
        setCategories(flat);
        setCategoriesReady(true);
      })
      .catch(() => {});
  }, [site]);

  const [editorDirty, setEditorDirty] = useState(false);
  const [dirtyGuardAction, setDirtyGuardAction] = useState<{ fn: () => void } | null>(null);

  const guardedAction = useCallback(
    (fn: () => void) => {
      if (editorDirty) {
        setDirtyGuardAction({ fn });
      } else {
        fn();
      }
    },
    [editorDirty]
  );

  useEffect(() => {
    if (!editorDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [editorDirty]);

  const isGuardDialogOpen = dirtyGuardAction !== null;

  const handleGuardConfirm = useCallback(() => {
    if (dirtyGuardAction) {
      dirtyGuardAction.fn();
      setDirtyGuardAction(null);
    }
  }, [dirtyGuardAction]);

  const handleGuardCancel = useCallback(() => {
    setDirtyGuardAction(null);
  }, []);

  const handleNavigate = useCallback(
    (view: DesktopView | MobileView, date: string) => {
      guardedAction(() => {
        setCenterDate(date);
        if (view === 'day' || view === 'week' || view === 'month' || view === 'year') {
          setDesktopView(view as DesktopView);
        }
      });
    },
    [guardedAction]
  );

  const d = new Date(centerDate + 'T12:00:00');
  const curYear = d.getFullYear();
  const curMonth = d.getMonth();

  const [rangeStart, rangeEnd] = useMemo(() => {
    if (desktopView === 'week') {
      const monday = getMondayOfWeek(centerDate);
      return [monday, addDays(monday, 6)] as [string, string];
    }
    if (desktopView === 'day') {
      return [centerDate, centerDate] as [string, string];
    }
    if (desktopView === 'year') {
      return getYearRange(curYear);
    }
    return getMonthRange(curYear, curMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopView, centerDate]);

  const { data, isLoading, error, reload, serviceDays } = useCalendarData(rangeStart, rangeEnd);

  const [calendarSettings, setCalendarSettings] = useState<CalendarSettings | undefined>(undefined);
  useEffect(() => {
    sitesApi
      .getCalendarSettings(site)
      .then(setCalendarSettings)
      .catch(() => {});
  }, [site]);

  const hasAutoSelectedRef = useRef(false);
  useEffect(() => {
    if (hasAutoSelectedRef.current || serviceDays.length === 0) return;
    const serviceDaySet = new Set(serviceDays);
    const todayDow = (new Date(today + 'T12:00:00').getDay() + 6) % 7;
    if (serviceDaySet.has(todayDow)) {
      hasAutoSelectedRef.current = true;
      return;
    }
    for (let i = 1; i <= 7; i++) {
      const candidate = addDays(today, i);
      const candidateDow = (new Date(candidate + 'T12:00:00').getDay() + 6) % 7;
      if (serviceDaySet.has(candidateDow)) {
        setCenterDate(candidate);
        hasAutoSelectedRef.current = true;
        return;
      }
    }
    hasAutoSelectedRef.current = true;
  }, [serviceDays, today]);

  const toolbarLabel = useMemo(() => {
    if (desktopView === 'week') return formatWeekLabel(getMondayOfWeek(centerDate));
    if (desktopView === 'day') return longDate(centerDate);
    if (desktopView === 'year') return String(curYear);
    return formatMonthLabel(curYear, curMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopView, centerDate]);

  const canGoPrev = useMemo(() => {
    if (desktopView === 'day') return centerDate > navMinDate;
    if (desktopView === 'week') return getMondayOfWeek(centerDate) > navMinDate;
    if (desktopView === 'month')
      return `${curYear}-${String(curMonth + 1).padStart(2, '0')}-01` > navMinDate;
    return curYear > new Date(navMinDate + 'T12:00:00').getFullYear();
  }, [desktopView, centerDate, curYear, curMonth, navMinDate]);

  const canGoNext = useMemo(() => {
    if (desktopView === 'day') return centerDate < navMaxDate;
    if (desktopView === 'week') return addDays(getMondayOfWeek(centerDate), 6) < navMaxDate;
    if (desktopView === 'month')
      return `${curYear}-${String(curMonth + 1).padStart(2, '0')}-01` < navMaxDate;
    return curYear < new Date(navMaxDate + 'T12:00:00').getFullYear();
  }, [desktopView, centerDate, curYear, curMonth, navMaxDate]);

  const handlePrev = useCallback(() => {
    if (!canGoPrev) return;
    guardedAction(() => {
      if (desktopView === 'day') {
        setCenterDate((prev) => addDays(prev, -1));
      } else if (desktopView === 'week') {
        setCenterDate((prev) => addDays(getMondayOfWeek(prev), -7));
      } else if (desktopView === 'year') {
        setCenterDate((prev) => {
          const y = new Date(prev + 'T12:00:00').getFullYear();
          return `${y - 1}-01-01`;
        });
      } else {
        setCenterDate((prev) => {
          const pd = new Date(prev + 'T12:00:00');
          const month = pd.getMonth() === 0 ? 11 : pd.getMonth() - 1;
          const year = pd.getMonth() === 0 ? pd.getFullYear() - 1 : pd.getFullYear();
          return `${year}-${String(month + 1).padStart(2, '0')}-01`;
        });
      }
    });
  }, [canGoPrev, desktopView, guardedAction]);

  const handleNext = useCallback(() => {
    if (!canGoNext) return;
    guardedAction(() => {
      if (desktopView === 'day') {
        setCenterDate((prev) => addDays(prev, 1));
      } else if (desktopView === 'week') {
        setCenterDate((prev) => addDays(getMondayOfWeek(prev), 7));
      } else if (desktopView === 'year') {
        setCenterDate((prev) => {
          const y = new Date(prev + 'T12:00:00').getFullYear();
          return `${y + 1}-01-01`;
        });
      } else {
        setCenterDate((prev) => {
          const pd = new Date(prev + 'T12:00:00');
          const month = pd.getMonth() === 11 ? 0 : pd.getMonth() + 1;
          const year = pd.getMonth() === 11 ? pd.getFullYear() + 1 : pd.getFullYear();
          return `${year}-${String(month + 1).padStart(2, '0')}-01`;
        });
      }
    });
  }, [canGoNext, desktopView, guardedAction]);

  const handleToday = useCallback(
    () => guardedAction(() => setCenterDate(today)),
    [today, guardedAction]
  );

  const handleEditEvent = useCallback(
    (event: News) => {
      navigate(sitePage(`/news/${event.id}/edit`));
    },
    [navigate, sitePage]
  );

  const [onboardingDate, setOnboardingDate] = useState<string | null>(null);
  const topCategories = useMemo(() => categories.filter((c) => c.parent_id === null), [categories]);

  // `?date=` opens a day, `&compose` its creation; read once per navigation, so
  // the command palette reaches the calendar it is already on.
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const readNavigation = useRef<string | null>(null);
  useEffect(() => {
    if (readNavigation.current === location.key) return;
    readNavigation.current = location.key;
    const date = searchParams.get('date');
    if (!date) return;
    const compose = searchParams.has('compose');
    guardedAction(() => {
      setCenterDate(date);
      setDesktopView('day');
      setMobileView('day');
      if (compose && canEdit) setOnboardingDate(date);
    });
    if (compose) {
      setSearchParams(
        (params) => {
          params.delete('compose');
          return params;
        },
        { replace: true }
      );
    }
  }, [location.key, searchParams, setSearchParams, guardedAction, canEdit]);

  useEffect(() => {
    if (!onboardingDate) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [onboardingDate]);

  const handleStartOnboarding = useCallback((date: string) => {
    setOnboardingDate(date);
  }, []);

  const [closureEditorOpen, setClosureEditorOpen] = useState(false);
  const [editingClosure, setEditingClosure] = useState<Closure | null>(null);
  const [closurePrefillDate, setClosurePrefillDate] = useState<string | undefined>(undefined);

  const openCreateClosure = useCallback((prefillDate?: string) => {
    setEditingClosure(null);
    setClosurePrefillDate(prefillDate);
    setClosureEditorOpen(true);
  }, []);

  const closeClosureEditor = useCallback(() => {
    setClosureEditorOpen(false);
    setEditingClosure(null);
    setClosurePrefillDate(undefined);
  }, []);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {onboardingDate && categoriesReady && (
        <MenuOnboardingWizard
          date={onboardingDate}
          categories={topCategories}
          onDone={() => {
            setOnboardingDate(null);
            reload();
          }}
          onCancel={() => setOnboardingDate(null)}
        />
      )}

      <>
        <CalendarToolbar
          label={toolbarLabel}
          phoneLabel={formatPhoneWeekLabel(getMondayOfWeek(centerDate))}
          onPrev={handlePrev}
          onNext={handleNext}
          onToday={handleToday}
          desktopView={desktopView}
          onDesktopView={(v) => guardedAction(() => setDesktopView(v))}
          mobileView={mobileView}
          onMobileView={(v) => guardedAction(() => setMobileView(v))}
          onAddMenu={(date) =>
            guardedAction(() => {
              setCenterDate(date);
              setDesktopView('day');
            })
          }
          onAddEvent={() => navigate(sitePage('/news/new?dated=1'))}
          onAddClosure={() => openCreateClosure(today)}
          canEdit={canEdit}
          canGoPrev={canGoPrev}
          canGoNext={canGoNext}
        />

        {isLoading && (
          <>
            <div className="hidden flex-1 flex-col overflow-hidden md:flex">
              {desktopView === 'week' ? (
                <WeekViewSkeleton />
              ) : desktopView === 'day' ? (
                <DayViewSkeleton />
              ) : (
                <MonthViewSkeleton />
              )}
            </div>
            <div className="flex flex-1 flex-col overflow-hidden md:hidden">
              {mobileView === 'week' ? <WeekViewSkeleton columnCount={7} /> : <DayViewSkeleton />}
            </div>
          </>
        )}
        {!isLoading && !!error && (
          <div className="flex flex-1 items-center justify-center p-8">
            <InlineError type={getErrorType(error)} onRetry={reload} />
          </div>
        )}

        {!isLoading && !error && (
          <>
            <div className="hidden flex-1 flex-col overflow-hidden md:flex">
              {desktopView === 'day' && (
                <DayView
                  selectedDate={centerDate}
                  data={data}
                  canEdit={canEdit}
                  serviceDays={serviceDays}
                  categories={categories}
                  onDateChange={setCenterDate}
                  onReload={reload}
                  onDirtyChange={setEditorDirty}
                  onEditEvent={handleEditEvent}
                  onStartOnboarding={handleStartOnboarding}
                />
              )}
              {desktopView === 'week' && (
                <WeekView
                  weekStart={getMondayOfWeek(centerDate)}
                  data={data}
                  canEdit={canEdit}
                  serviceDays={serviceDays}
                  categories={categories}
                  onReload={reload}
                  onDirtyChange={setEditorDirty}
                  onEditEvent={handleEditEvent}
                  onStartOnboarding={handleStartOnboarding}
                />
              )}
              {desktopView === 'month' && (
                <MonthView
                  year={curYear}
                  month={curMonth}
                  data={data}
                  canEdit={canEdit}
                  serviceDays={serviceDays}
                  categories={categories}
                  onNavigate={handleNavigate}
                  onReload={reload}
                  onEditEvent={handleEditEvent}
                />
              )}
              {desktopView === 'year' && (
                <YearView
                  year={curYear}
                  data={data}
                  canEdit={canEdit}
                  calendarSettings={calendarSettings}
                  onNavigate={handleNavigate}
                  onReload={reload}
                />
              )}
            </div>

            <div className="flex flex-1 flex-col overflow-hidden md:hidden">
              {mobileView === 'day' && (
                <DayView
                  selectedDate={centerDate}
                  data={data}
                  canEdit={canEdit}
                  serviceDays={serviceDays}
                  categories={categories}
                  onDateChange={setCenterDate}
                  onReload={reload}
                  onDirtyChange={setEditorDirty}
                  onEditEvent={handleEditEvent}
                  onStartOnboarding={handleStartOnboarding}
                />
              )}
              {mobileView === 'week' && (
                <WeekView
                  weekStart={getMondayOfWeek(centerDate)}
                  data={data}
                  canEdit={canEdit}
                  serviceDays={serviceDays}
                  categories={categories}
                  onReload={reload}
                  onDirtyChange={setEditorDirty}
                  onEditEvent={handleEditEvent}
                  onStartOnboarding={handleStartOnboarding}
                />
              )}
            </div>
          </>
        )}
      </>

      <ClosureEditor
        open={closureEditorOpen}
        closure={editingClosure}
        prefillStart={closurePrefillDate}
        onClose={closeClosureEditor}
        onSaved={() => {
          closeClosureEditor();
          reload();
        }}
      />

      <AlertDialog
        open={isGuardDialogOpen}
        onOpenChange={(open) => {
          if (!open) handleGuardCancel();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Modifications non sauvegardées</AlertDialogTitle>
            <AlertDialogDescription>
              Vous avez des modifications non enregistrées. Si vous continuez, elles seront perdues.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleGuardCancel}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleGuardConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Continuer sans sauvegarder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
