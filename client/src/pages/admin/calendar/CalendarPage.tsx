import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import {
  addDays,
  getMondayOf,
  longDate,
  MONTH_NAMES,
  monthBounds,
  parisToday,
  weekdayOf,
} from '@/lib/date-utils';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { categoriesApi } from '@/lib/api/categories';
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

function formatWeekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const m = new Date(monday + 'T12:00:00');
  const s = new Date(sunday + 'T12:00:00');
  if (m.getMonth() === s.getMonth()) {
    return `${m.getDate()} – ${s.getDate()} ${MONTH_NAMES[m.getMonth()]} ${m.getFullYear()}`;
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
  const [editorDirty, setEditorDirty] = useState(false);
  const isWide = useMediaQuery('(min-width: 768px)');
  const [wide, setWide] = useState(isWide);
  const view: DesktopView = wide ? desktopView : mobileView;
  if (wide !== isWide) {
    setWide(isWide);
    // Another view would drop the unsaved changes of the one on screen.
    if (editorDirty && (view === 'day' || view === 'week')) {
      setDesktopView(view);
      setMobileView(view);
    }
  }
  // What the label names and the arrows step by: a phone moves by whole weeks.
  const step = wide ? desktopView : 'week';
  const [centerDate, setCenterDate] = useState(today);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  // The menu creation lays out its steps from the categories.
  const [categoriesReady, setCategoriesReady] = useState(false);
  useEffect(() => {
    categoriesApi
      .list(site)
      .then((cats) => {
        setCategories(cats);
        setCategoriesReady(true);
      })
      .catch(() => {});
  }, [site]);

  const { guarded, dialog: guardDialog } = useUnsavedGuard(editorDirty);

  const handleNavigate = useCallback(
    (target: DesktopView, date: string) => {
      guarded(() => {
        setCenterDate(date);
        setDesktopView(target);
      });
    },
    [guarded]
  );

  const d = new Date(centerDate + 'T12:00:00');
  const curYear = d.getFullYear();
  const curMonth = d.getMonth();

  const [rangeStart, rangeEnd] = useMemo<[string, string]>(() => {
    if (step === 'month') return monthBounds(curYear, curMonth);
    if (step === 'year') return [`${curYear}-01-01`, `${curYear}-12-31`];
    // The day view shows its whole week too.
    const monday = getMondayOf(centerDate);
    return [monday, addDays(monday, 6)];
  }, [step, centerDate, curYear, curMonth]);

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
    hasAutoSelectedRef.current = true;
    const upcoming = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const next = upcoming.find((date) => serviceDays.includes(weekdayOf(date)));
    if (next) setCenterDate(next);
  }, [serviceDays, today]);

  const toolbarLabel = useMemo(() => {
    if (step === 'week') return formatWeekLabel(getMondayOf(centerDate));
    if (step === 'day') return longDate(centerDate);
    if (step === 'year') return String(curYear);
    return `${MONTH_NAMES[curMonth]} ${curYear}`;
  }, [step, centerDate, curYear, curMonth]);

  const canGoPrev = useMemo(() => {
    if (step === 'day') return centerDate > navMinDate;
    if (step === 'week') return getMondayOf(centerDate) > navMinDate;
    if (step === 'month')
      return `${curYear}-${String(curMonth + 1).padStart(2, '0')}-01` > navMinDate;
    return curYear > new Date(navMinDate + 'T12:00:00').getFullYear();
  }, [step, centerDate, curYear, curMonth, navMinDate]);

  const canGoNext = useMemo(() => {
    if (step === 'day') return centerDate < navMaxDate;
    if (step === 'week') return addDays(getMondayOf(centerDate), 6) < navMaxDate;
    if (step === 'month')
      return `${curYear}-${String(curMonth + 1).padStart(2, '0')}-01` < navMaxDate;
    return curYear < new Date(navMaxDate + 'T12:00:00').getFullYear();
  }, [step, centerDate, curYear, curMonth, navMaxDate]);

  const handlePrev = useCallback(() => {
    if (!canGoPrev) return;
    guarded(() => {
      if (step === 'day') {
        setCenterDate((prev) => addDays(prev, -1));
      } else if (step === 'week') {
        setCenterDate((prev) => addDays(getMondayOf(prev), -7));
      } else if (step === 'year') {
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
  }, [canGoPrev, step, guarded]);

  const handleNext = useCallback(() => {
    if (!canGoNext) return;
    guarded(() => {
      if (step === 'day') {
        setCenterDate((prev) => addDays(prev, 1));
      } else if (step === 'week') {
        setCenterDate((prev) => addDays(getMondayOf(prev), 7));
      } else if (step === 'year') {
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
  }, [canGoNext, step, guarded]);

  const handleToday = useCallback(() => guarded(() => setCenterDate(today)), [today, guarded]);

  const handleEditEvent = useCallback(
    (event: News) => {
      navigate(sitePage(`/news/${event.id}/edit`));
    },
    [navigate, sitePage]
  );

  const [onboardingDate, setOnboardingDate] = useState<string | null>(null);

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
    hasAutoSelectedRef.current = true;
    const compose = searchParams.has('compose');
    guarded(() => {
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
  }, [location.key, searchParams, setSearchParams, guarded, canEdit]);

  useEffect(() => {
    if (!onboardingDate) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [onboardingDate]);

  const [closureEditorOpen, setClosureEditorOpen] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {onboardingDate && categoriesReady && (
        <MenuOnboardingWizard
          key={onboardingDate}
          date={onboardingDate}
          categories={categories}
          onDone={() => {
            setOnboardingDate(null);
            reload();
          }}
          onCancel={() => setOnboardingDate(null)}
        />
      )}

      <CalendarToolbar
        label={toolbarLabel}
        phoneLabel={formatPhoneWeekLabel(getMondayOf(centerDate))}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        desktopView={desktopView}
        onDesktopView={(v) => guarded(() => setDesktopView(v))}
        mobileView={mobileView}
        onMobileView={(v) => guarded(() => setMobileView(v))}
        onAddMenu={(date) =>
          guarded(() => {
            setCenterDate(date);
            setDesktopView('day');
            setMobileView('day');
          })
        }
        onAddEvent={() => navigate(sitePage('/news/new?dated=1'))}
        onAddClosure={() => setClosureEditorOpen(true)}
        canEdit={canEdit}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
      />

      {isLoading &&
        (view === 'week' ? (
          <WeekViewSkeleton columnCount={wide ? undefined : 7} />
        ) : view === 'day' ? (
          <DayViewSkeleton />
        ) : (
          <MonthViewSkeleton />
        ))}
      {!isLoading && !!error && (
        <div className="flex flex-1 items-center justify-center p-8">
          <InlineError type={getErrorType(error)} onRetry={reload} />
        </div>
      )}

      {!isLoading && !error && (
        <>
          {view === 'day' && (
            <DayView
              selectedDate={centerDate}
              data={data}
              canEdit={canEdit}
              serviceDays={serviceDays}
              categories={categories}
              onDateChange={(date) => guarded(() => setCenterDate(date))}
              onReload={reload}
              onDirtyChange={setEditorDirty}
              onEditEvent={handleEditEvent}
              onStartOnboarding={setOnboardingDate}
            />
          )}
          {view === 'week' && (
            <WeekView
              key={rangeStart}
              weekStart={rangeStart}
              data={data}
              canEdit={canEdit}
              serviceDays={serviceDays}
              categories={categories}
              onReload={reload}
              onDirtyChange={setEditorDirty}
              onEditEvent={handleEditEvent}
              onStartOnboarding={setOnboardingDate}
            />
          )}
          {view === 'month' && (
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
          {view === 'year' && (
            <YearView
              year={curYear}
              data={data}
              canEdit={canEdit}
              calendarSettings={calendarSettings}
              onNavigate={handleNavigate}
              onReload={reload}
            />
          )}
        </>
      )}

      <ClosureEditor
        open={closureEditorOpen}
        prefillStart={today}
        onClose={() => setClosureEditorOpen(false)}
        onSaved={() => {
          setClosureEditorOpen(false);
          reload();
        }}
      />

      {guardDialog}
    </div>
  );
}
