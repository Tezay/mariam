/** Read-only: a site's name and activation are contract matters, handled by the operator. */
import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router';
import { ArrowLeft, Users, CalendarClock, CheckCircle2 } from 'lucide-react';
import { membersApi, type Member } from '@/lib/api/members';
import type { SiteRef } from '@/lib/api/client';
import { SiteProvider } from '@/contexts/SiteContext';
import { useOrgSites } from '@/features/analytics/hooks/useAnalyticsQueries';
import { useOrgRef } from '@/hooks/useOrgRef';
import { StatTile, StatusPill } from './ui';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/InlineError';
import { getErrorType } from '@/lib/api/errors';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { Page } from '@/components/layout/Page';
import { NotFoundIllustration } from '@/components/illustrations';
import { Skeleton } from '@/components/ui/skeleton';
import { RoleBadge } from '@/components/dashboard/RoleBadge';
import { menuStatusLabel } from '@/lib/menu-status';
import { DataTable, type DataTableColumn } from '@/components/dashboard/DataTable';
import { SiteWeekCalendar } from './site/SiteWeekCalendar';
import { TrafficView } from '@/features/analytics/TrafficView';
import { SatisfactionView } from '@/features/analytics/SatisfactionView';
import { useOrgPage } from '@/contexts/PlaceContext';
import { SubscriptionBadge } from '@/features/subscription/SubscriptionBadge';
import { siteBadge, siteBadgeTitle } from '@/features/subscription/subscription-view';
import { useOrgSubscriptions } from '@/features/subscription/useSubscription';

const SITE_USER_COLUMNS: DataTableColumn<Member>[] = [
  {
    key: 'email',
    header: 'Adresse e-mail',
    render: (user) => <span className="font-medium">{user.email}</span>,
    sortValue: (user) => user.email,
  },
  {
    key: 'role',
    header: 'Rôle',
    render: (user) => <RoleBadge role={user.role} />,
    sortValue: (user) => user.role,
  },
  {
    key: 'status',
    header: 'Statut',
    render: (user) => <StatusPill active={user.is_active} />,
    sortValue: (user) => (user.is_active ? 1 : 0),
  },
];

export function OrgSiteDetailPage() {
  const { site: slug } = useParams<{ site: string }>();
  const orgPage = useOrgPage();
  const org = useOrgRef()?.org;
  const { data: sites, isPending, error, refetch } = useOrgSites();
  const site = sites?.find((candidate) => candidate.slug === slug) ?? null;
  const ref = useMemo<SiteRef | null>(
    () => (org && slug ? { org, site: slug } : null),
    [org, slug]
  );
  const [users, setUsers] = useState<Member[]>([]);
  const { data: subscriptions } = useOrgSubscriptions();
  const subscription = subscriptions?.find((item) => item.site === slug);

  useEffect(() => {
    if (!ref) return;
    membersApi
      .list(ref)
      .then(setUsers)
      .catch(() => setUsers([]));
  }, [ref]);

  if (isPending) {
    return (
      <Page>
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </Page>
    );
  }
  if (error) {
    return (
      <Page>
        <InlineError type={getErrorType(error)} onRetry={refetch} />
      </Page>
    );
  }
  if (!site || !ref) {
    return (
      <Page>
        <EmptyState
          illustration={<NotFoundIllustration />}
          title="Site introuvable"
          action={
            <Button asChild>
              <Link to={orgPage('/sites')}>Retour aux sites</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      <Link
        to={orgPage('/sites')}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Sites
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            {site.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">/{site.slug}</p>
        </div>
        <span className="inline-flex" title={siteBadgeTitle(subscription)}>
          <SubscriptionBadge badge={siteBadge(site.is_active, subscription)} />
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatTile label="Comptes" value={site.member_count} icon={Users} />
        <StatTile label="Événements à venir" value={site.upcoming_events} icon={CalendarClock} />
        <StatTile
          label="Menu du jour"
          value={menuStatusLabel(site.today_menu_status)}
          icon={CheckCircle2}
        />
      </div>

      <SiteProvider site={ref}>
        <div>
          <h2 className="mb-3 text-sm font-medium text-foreground">Consultations du menu</h2>
          <TrafficView />
        </div>

        <div>
          <h2 className="mb-3 text-sm font-medium text-foreground">Satisfaction</h2>
          <SatisfactionView />
        </div>
      </SiteProvider>

      <div>
        <SiteWeekCalendar site={ref} />
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium text-foreground">Comptes de ce site</h2>
        <DataTable
          rows={users}
          columns={SITE_USER_COLUMNS}
          rowKey={(user) => user.id}
          defaultSortKey="email"
          defaultAscending
          minWidthClassName="min-w-[420px]"
          emptyState={
            <EmptyState
              icon={Users}
              title="Aucun compte"
              description="Les comptes de ce site sont invités par son administrateur."
            />
          }
        />
      </div>
    </Page>
  );
}
