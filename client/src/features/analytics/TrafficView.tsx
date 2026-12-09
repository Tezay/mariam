import { AlertTriangle, Clock, Eye, Gauge, MonitorPlay, QrCode, Users } from 'lucide-react';
import type { TrafficSiteRow } from '@/lib/api/analytics';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatsIllustration } from '@/components/illustrations';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { publicPageUrl } from '@/lib/public-page';
import { DataTable, type DataTableColumn } from '@/components/dashboard/DataTable';
import { KpiCard } from './ui/KpiCard';
import { rateDelta } from './ui/delta';
import { PeriodSelector } from './ui/PeriodSelector';
import { SitePicker, type SiteOption } from './ui/SitePicker';
import { TrafficTrendChart } from './ui/charts/TrafficTrendChart';
import { HourlyProfileChart } from './ui/charts/HourlyProfileChart';
import { useAnalyticsFilters } from './hooks/useAnalyticsFilters';
import { useAnalyticsTraffic } from './hooks/useAnalyticsQueries';
import {
  capacityReachedLine,
  formatNumber,
  formatRelative,
  plural,
  PLACEHOLDER,
  qrLine,
} from './format';

interface TrafficViewProps {
  sites?: SiteOption[];
  onSiteClick?: (site: string) => void;
}

const COLUMNS: DataTableColumn<TrafficSiteRow>[] = [
  {
    key: 'name',
    header: 'Site',
    render: (row) => <span className="font-medium">{row.name}</span>,
    sortValue: (row) => row.name,
  },
  {
    key: 'views',
    header: 'Consultations',
    align: 'right',
    render: (row) => formatNumber(row.views),
    sortValue: (row) => row.views,
  },
  {
    key: 'unique_visitors',
    header: 'Visiteurs uniques',
    align: 'right',
    render: (row) => formatNumber(row.unique_visitors),
    sortValue: (row) => row.unique_visitors,
  },
  {
    key: 'delta_pct',
    header: 'Évolution',
    align: 'right',
    render: (row) => {
      const delta = rateDelta(row.delta_pct, formatRelative(row.delta_pct));
      return delta ? (
        <span className={delta.tone === 'positive' ? 'text-emerald-600' : 'text-red-600'}>
          {delta.text}
        </span>
      ) : (
        <span className="text-muted-foreground">{PLACEHOLDER}</span>
      );
    },
    sortValue: (row) => row.delta_pct,
  },
];

function peakHourLabel(profile: { hour: number; views: number }[]): string {
  const peak = profile.reduce((best, slot) => (slot.views > best.views ? slot : best), {
    hour: -1,
    views: 0,
  });
  if (peak.views === 0) return PLACEHOLDER;
  return `${String(peak.hour).padStart(2, '0')}h – ${String((peak.hour + 1) % 24).padStart(2, '0')}h`;
}

export function TrafficView({ sites = [], onSiteClick }: TrafficViewProps) {
  const { filters, query, setPeriod, setCustomRange, setSites } = useAnalyticsFilters();
  const { data, isLoading, isError } = useAnalyticsTraffic(query);
  const site = useOptionalSiteRef();

  const totals = data?.totals;
  const capacityLine = data ? capacityReachedLine(data.capacity_reached) : null;
  const kindViews = (kind: string) =>
    data?.by_page_kind.find((row) => row.page_kind === kind)?.views ?? 0;
  const scans = qrLine(kindViews('screen_qr'), kindViews('poster_qr'));
  const isComparative = (data?.by_site.length ?? 0) > 1;
  const hasTraffic = (totals?.views ?? 0) > 0 || (totals?.screens ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div data-tour="stats-period" className="flex flex-wrap items-center justify-between gap-3">
        <PeriodSelector
          period={filters.period}
          start={filters.start}
          end={filters.end}
          onPeriodChange={setPeriod}
          onCustomRange={setCustomRange}
        />
        <SitePicker sites={sites} selected={filters.sites} onChange={setSites} />
      </div>

      {isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Consultations indisponibles"
          description="Les données n'ont pas pu être chargées. Réessayez dans un instant."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard
              label="Consultations"
              icon={Eye}
              loading={isLoading}
              value={formatNumber(totals?.views)}
              hint="pages de menu ouvertes"
            />
            <KpiCard
              label="Visiteurs uniques"
              icon={Users}
              loading={isLoading}
              value={formatNumber(totals?.unique_visitors)}
              hint="estimation, sans cookie"
            />
            <KpiCard
              label="Heure de pointe"
              icon={Clock}
              loading={isLoading}
              value={data ? peakHourLabel(data.hour_profile) : PLACEHOLDER}
              hint="créneau le plus consulté"
            />
            <KpiCard
              label="Écrans TV"
              icon={MonitorPlay}
              loading={isLoading}
              value={totals?.screens != null ? formatNumber(totals.screens) : PLACEHOLDER}
              hint="écrans allumés, au plus un même jour"
            />
          </div>

          {capacityLine && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Gauge className="h-4 w-4 shrink-0" />
              {capacityLine}
            </p>
          )}

          {scans && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <QrCode className="h-4 w-4 shrink-0" />
              {scans}
            </p>
          )}

          {isLoading && <Skeleton className="h-64 rounded-xl" />}

          {!isLoading && !hasTraffic && (
            <EmptyState
              illustration={<StatsIllustration />}
              title="Pas encore de consultations"
              description={
                "Affichez le QR code sur les tables ou l'écran TV\u00a0: les chiffres arrivent dès les premières visites."
              }
              action={
                site && (
                  <Button asChild variant="outline">
                    <a
                      href={publicPageUrl(site.org, site.site)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Voir la page étudiante
                    </a>
                  </Button>
                )
              }
            />
          )}

          {!isLoading && data && hasTraffic && (
            <>
              {data.granularity === 'day' && (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">Consultations par jour</h2>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <TrafficTrendChart series={data.series} />
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Consultations par heure</h2>
                  {totals && totals.org_root_views > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {formatNumber(totals.org_root_views)}{' '}
                      {plural(totals.org_root_views, 'arrivée')} par la page d'accueil de
                      l'organisation
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <HourlyProfileChart profile={data.hour_profile} />
                </div>
              </section>

              {isComparative && (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">Comparaison des sites</h2>
                  <DataTable
                    rows={data.by_site}
                    columns={COLUMNS}
                    rowKey={(row) => row.site}
                    defaultSortKey="views"
                    minWidthClassName="min-w-[520px]"
                    onRowClick={onSiteClick ? (row) => onSiteClick(row.site) : undefined}
                  />
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
