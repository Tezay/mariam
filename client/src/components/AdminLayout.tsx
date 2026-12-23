import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import { usePlace } from '@/contexts/PlaceContext';
import { useSiteRef } from '@/contexts/SiteContext';
import { ACCOUNT_PATH, sitePath } from '@/lib/dashboard-routes';
import { sitesApi, type ServiceHours } from '@/lib/api/sites';
import { isInServiceHours } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { type SidebarNavItem } from '@/components/layout/Sidebar';
import { type PageTitleMap } from '@/components/layout/Topbar';
import { usePwaOnboarding } from '@/hooks/usePwaOnboarding';
import { useSecurityOnboarding } from '@/hooks/useSecurityOnboarding';
import { TourHost } from '@/features/tour/TourHost';
import { subscriptionBanner } from '@/features/subscription/subscription-view';
import { useSiteSubscription } from '@/features/subscription/useSubscription';
import { SUPPORT_EMAIL } from '@/lib/runtime-config';
import { publicPageUrl } from '@/lib/public-page';
import { SETTINGS_SECTIONS } from '@/lib/settings-sections';
import { useSetupSteps, useSiteTodo, useTodoRefresh } from '@/features/setup/useSiteTodo';
import { SetupPanel, SetupTrigger } from '@/features/setup/SetupGuide';
import {
  CalendarDays,
  ChartColumn,
  ChefHat,
  BookOpen,
  Newspaper,
  Settings,
  Lock,
  CalendarClock,
  Eye,
  UserPlus,
  X,
} from 'lucide-react';

const PAGES: [string, string][] = [
  ['/calendar', 'Calendrier'],
  ['/service', 'Service'],
  ['/catalogue', 'Catalogue'],
  ['/news', 'Actualités'],
  ['/closures', 'Fermetures'],
  ['/stats', 'Statistiques et avis'],
  ...SETTINGS_SECTIONS.map(({ path, label }): [string, string] => [`/settings/${path}`, label]),
  ['/settings', 'Réglages'],
];

const BOTTOM_NAV_PAGES = ['/calendar', '/service', '/catalogue', '/stats'];

export function AdminLayout() {
  const { user } = useAuth();
  const site = useSiteRef();
  const { role } = usePlace();
  const { pathname } = useLocation();
  useTodoRefresh();
  const { data: todo } = useSiteTodo(site);
  const steps = useSetupSteps(todo, site, role);
  const [guideOpen, setGuideOpen] = useState(false);
  const base = sitePath(site);
  const [serviceHours, setServiceHours] = useState<ServiceHours>({});
  const [duringService, setDuringService] = useState(false);
  const [siteDisabled, setSiteDisabled] = useState(false);
  const { data: subscription } = useSiteSubscription(site, role === 'admin');
  const [renewalHidden, setRenewalHidden] = useState(false);

  useSecurityOnboarding(user, '/admin/security');
  usePwaOnboarding('/admin/install');

  useEffect(() => {
    window.umami?.identify({ role });
  }, [role]);

  useEffect(() => {
    sitesApi
      .getOwn(site)
      .then((own) => {
        setServiceHours(own.service_hours);
        setSiteDisabled(own.is_active === false);
      })
      .catch(() => {});
  }, [site]);

  useEffect(() => {
    const check = () => setDuringService(isInServiceHours(serviceHours));
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [serviceHours]);

  const servicePulse = duringService ? (
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
    </span>
  ) : undefined;

  const missing = todo?.menus_due.length ?? 0;
  const calendarBadge =
    missing > 0 ? (
      <span
        title={`${missing} ${missing > 1 ? 'jours' : 'jour'} sans menu publié`}
        className="flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-amber-100 px-1 text-[0.6875rem] font-semibold leading-none text-amber-800 dark:bg-amber-400 dark:text-amber-950"
      >
        {missing}
      </span>
    ) : undefined;

  const navItems: SidebarNavItem[] = [
    {
      to: `${base}/calendar`,
      label: 'Calendrier',
      icon: <CalendarDays className="h-5 w-5" />,
      badge: calendarBadge,
      section: 'Menus',
    },
    {
      to: `${base}/service`,
      label: 'Service',
      icon: <ChefHat className="h-5 w-5" />,
      badge: servicePulse,
      section: 'Menus',
    },
    {
      to: `${base}/catalogue`,
      label: 'Catalogue',
      icon: <BookOpen className="h-5 w-5" />,
      section: 'Menus',
    },
    {
      to: `${base}/news`,
      label: 'Actualités',
      icon: <Newspaper className="h-5 w-5" />,
      section: 'Étudiants',
    },
    {
      to: `${base}/stats`,
      label: 'Statistiques et avis',
      shortLabel: 'Stats',
      icon: <ChartColumn className="h-5 w-5" />,
      section: 'Étudiants',
    },
    {
      to: publicPageUrl(site.org, site.site),
      label: 'Voir la page étudiante',
      icon: <Eye className="h-5 w-5" />,
      section: 'Étudiants',
      moreOnly: true,
      external: true,
    },
    ...(role === 'admin'
      ? [
          {
            to: `${base}/settings`,
            label: 'Réglages',
            icon: <Settings className="h-5 w-5" />,
            section: 'Administration',
            footer: true,
          },
          {
            to: `${base}/settings/team`,
            label: "Inviter quelqu'un",
            icon: <UserPlus className="h-5 w-5" />,
            section: 'Administration',
            moreOnly: true,
          },
        ]
      : []),
  ];

  const pageTitles: PageTitleMap = [
    ...PAGES.map(([page, title]): [string, string] => [base + page, title]),
    [ACCOUNT_PATH, 'Mon compte'],
  ];

  const renewal =
    subscription && !renewalHidden && !pathname.startsWith(`${base}/settings/subscription`)
      ? subscriptionBanner(subscription)
      : null;
  const banner = siteDisabled ? (
    <div
      role="status"
      className="flex items-start gap-2 border-b border-border bg-muted px-4 py-2.5 text-sm text-muted-foreground sm:px-6"
    >
      <Lock className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        Ce site est désactivé : sa page publique n'est plus accessible et ses données ne peuvent
        plus être modifiées. Elles restent consultables. Pour le réactiver ou obtenir une copie de
        vos données, écrivez au support
        {SUPPORT_EMAIL && (
          <>
            {' '}
            :{' '}
            <a className="font-medium text-foreground underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
          </>
        )}
        .
      </p>
    </div>
  ) : renewal ? (
    <div
      role="status"
      className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200 sm:px-6"
    >
      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">
        {renewal}{' '}
        <Link to={`${base}/settings/subscription`} className="font-medium underline">
          Voir l'abonnement
        </Link>
      </p>
      <button
        type="button"
        aria-label="Masquer"
        onClick={() => setRenewalHidden(true)}
        className="-m-1 shrink-0 rounded-xl p-1 hover:bg-amber-100 dark:hover:bg-amber-500/20"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  ) : undefined;

  // One of its steps points at the calendar's own toolbar.
  const onCalendar = pathname === base || pathname.startsWith(`${base}/calendar`);
  const withGuide = steps.some((step) => !step.done);

  return (
    <>
      <DashboardShell
        navItems={navItems}
        homePath={base}
        bottomNavPaths={BOTTOM_NAV_PAGES.map((page) => base + page)}
        pageTitles={pageTitles}
        fallbackTitle="Admin"
        showSearch
        showNotifications
        accountPath={ACCOUNT_PATH}
        banner={banner}
        sidebarExtra={
          withGuide && (
            <SetupTrigger steps={steps} place="sidebar" onOpen={() => setGuideOpen(true)} />
          )
        }
        topbarExtra={
          withGuide && (
            <SetupTrigger steps={steps} place="topbar" onOpen={() => setGuideOpen(true)} />
          )
        }
      />
      {(withGuide || guideOpen) && (
        <SetupPanel steps={steps} open={guideOpen} onOpenChange={setGuideOpen} />
      )}
      <TourHost
        tour="orientation"
        enabled={onCalendar && todo !== undefined}
        withGuide={withGuide}
      />
    </>
  );
}
