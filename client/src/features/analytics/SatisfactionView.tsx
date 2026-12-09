import { useState } from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle,
  Download,
  Heart,
  MessageSquareHeart,
  QrCode,
  SmilePlus,
  Users,
  Utensils,
} from 'lucide-react';
import type { SatisfactionDishRow, SatisfactionSiteRow } from '@/lib/api/analytics';
import { sitesApi, type PosterLayout } from '@/lib/api/sites';
import { Button } from '@/components/ui/button';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { ReviewsIllustration } from '@/components/illustrations';
import { DataTable, type DataTableColumn } from '@/components/dashboard/DataTable';
import { ReliabilityBadge } from '@/features/rating/ReliabilityBadge';
import { ADJUSTED_HINT } from '@/features/rating/reading';
import { downloadBlob } from '@/lib/download';
import { notify } from '@/lib/toast';
import { KpiCard } from './ui/KpiCard';
import { rateDelta } from './ui/delta';
import { PeriodSelector } from './ui/PeriodSelector';
import { SitePicker, type SiteOption } from './ui/SitePicker';
import { RatingDistribution } from './ui/RatingDistribution';
import { SatisfactionTrendChart } from './ui/charts/SatisfactionTrendChart';
import { useAnalyticsFilters } from './hooks/useAnalyticsFilters';
import { useAnalyticsSatisfaction } from './hooks/useAnalyticsQueries';
import {
  PLACEHOLDER,
  formatDayLabel,
  formatNumber,
  formatPercent,
  formatPoints,
  plural,
} from './format';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { sitePath } from '@/lib/dashboard-routes';

interface SatisfactionViewProps {
  sites?: SiteOption[];
  onSiteClick?: (site: string) => void;
  onDishClick?: (dish: SatisfactionDishRow) => void;
}

const SERIES_TITLES = {
  hour: 'Heure par heure',
  day: 'Jour par jour',
  week: 'Semaine par semaine',
} as const;

const SITE_COLUMNS: DataTableColumn<SatisfactionSiteRow>[] = [
  {
    key: 'name',
    header: 'Site',
    render: (row) => <span className="font-medium">{row.name}</span>,
    sortValue: (row) => row.name,
  },
  {
    key: 'share',
    header: 'Ont aimé',
    align: 'right',
    render: (row) => formatPercent(row.share),
    sortValue: (row) => row.share,
  },
  {
    key: 'votes',
    header: 'Avis',
    align: 'right',
    render: (row) => formatNumber(row.votes),
    sortValue: (row) => row.votes,
  },
  {
    key: 'participation_rate',
    header: 'Participation',
    align: 'right',
    render: (row) => formatPercent(row.participation_rate),
    sortValue: (row) => row.participation_rate,
  },
];

function dishColumns(withSite: boolean): DataTableColumn<SatisfactionDishRow>[] {
  return [
    {
      key: 'name',
      header: 'Plat',
      render: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    ...(withSite
      ? [
          {
            key: 'site',
            header: 'Site',
            render: (row: SatisfactionDishRow) => row.site_name,
            sortValue: (row: SatisfactionDishRow) => row.site_name,
          },
        ]
      : []),
    {
      key: 'votes',
      header: 'Avis',
      align: 'right',
      render: (row) => formatNumber(row.votes),
      sortValue: (row) => row.votes,
    },
    {
      key: 'adjusted',
      header: <span title={ADJUSTED_HINT}>Ont aimé</span>,
      align: 'right',
      render: (row) => formatPercent(row.adjusted),
      sortValue: (row) => row.adjusted,
    },
    {
      key: 'reliability',
      header: 'Fiabilité',
      render: (row) => <ReliabilityBadge value={row.reliability} />,
      sortValue: (row) => row.votes,
    },
    {
      key: 'last_served',
      header: 'Dernier passage',
      align: 'right',
      render: (row) => (row.last_served ? formatDayLabel(row.last_served) : PLACEHOLDER),
      sortValue: (row) => row.last_served,
    },
  ];
}

function DishList({
  rows,
  onDishClick,
}: {
  rows: SatisfactionDishRow[];
  onDishClick?: (dish: SatisfactionDishRow) => void;
}) {
  return (
    <ul className="space-y-1">
      {rows.map((row) => {
        const body = (
          <>
            <span className="min-w-0 flex-1 truncate text-foreground">{row.name}</span>
            <ReliabilityBadge value={row.reliability} />
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {formatPercent(row.adjusted)} · {formatNumber(row.votes)} {plural(row.votes, 'avis')}
            </span>
          </>
        );
        return (
          <li key={`${row.site}-${row.dish_id}`}>
            {onDishClick ? (
              <button
                type="button"
                onClick={() => onDishClick(row)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1 text-left text-sm transition-colors hover:bg-muted/60"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-2 py-1 text-sm">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PosterCard({ firstSignal, solid }: { firstSignal: number; solid: number }) {
  const site = useOptionalSiteRef();
  const [pending, setPending] = useState<PosterLayout | null>(null);
  if (!site) return null;

  const download = async (layout: PosterLayout) => {
    setPending(layout);
    try {
      const name = layout === 'tent' ? 'chevalet' : 'affiche';
      downloadBlob(await sitesApi.votePoster(site, layout), `${name}-${site.site}.pdf`);
    } catch {
      notify.error("L'affiche n'a pas pu être préparée");
    } finally {
      setPending(null);
    }
  };

  return (
    <section
      id="poster"
      className="scroll-mt-4 space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <div>
        <h2 className="text-sm font-semibold text-foreground">Obtenir plus d'avis</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Il faut au moins {firstSignal} avis sur un plat pour un premier signal, {solid} pour un
          résultat solide.
        </p>
      </div>
      <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3 sm:flex-row sm:items-center">
        <QrCode className="hidden h-8 w-8 shrink-0 text-primary sm:block" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">Affiche de la page du restaurant</p>
          <p className="text-sm text-muted-foreground">
            Son QR code mène au menu, aux infos du restaurant et, après le repas, à la question. À
            poser sur les tables et au retour plateaux.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {(
            [
              ['a4', 'Affiche A4'],
              ['tent', 'Chevalet de table'],
            ] as const
          ).map(([layout, label]) => (
            <Button
              key={layout}
              variant="outline"
              size="sm"
              disabled={pending !== null}
              onClick={() => download(layout)}
            >
              <Download className="h-4 w-4" />
              {pending === layout ? 'Préparation…' : label}
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SatisfactionView({ sites = [], onSiteClick, onDishClick }: SatisfactionViewProps) {
  const role = useOptionalPlace()?.role;
  const site = useOptionalSiteRef();
  const { filters, query, setPeriod, setCustomRange, setSites } = useAnalyticsFilters();
  const { data, isLoading, isError } = useAnalyticsSatisfaction(query);

  const summary = data?.summary;
  const settings = data?.settings;
  const isComparative = (data?.by_site.length ?? 0) > 1;
  const hasVotes = (summary?.votes ?? 0) > 0;
  const voteOff =
    settings !== undefined && settings.site_count > 0 && settings.sites_with_vote === 0;
  const silentSites = settings ? settings.site_count - settings.sites_with_vote : 0;
  // Only a site's own admin can act on a link to its settings.
  const ownSite = settings?.site_count === 1 && role === 'admin' && site;
  const dishes = data?.dishes ?? [];
  const watched = dishes.filter((dish) => dish.to_watch);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
          title="Avis indisponibles"
          description="Les données n'ont pas pu être chargées. Réessayez dans un instant."
        />
      ) : (
        <>
          <div
            className={
              isComparative
                ? 'grid grid-cols-2 gap-3 lg:grid-cols-4'
                : 'grid grid-cols-1 gap-3 sm:grid-cols-3'
            }
          >
            <KpiCard
              label="Ont aimé le menu"
              icon={Heart}
              loading={isLoading}
              value={formatPercent(summary?.share)}
              delta={rateDelta(summary?.delta, formatPoints(summary?.delta))}
              hint={
                summary && summary.votes > 0
                  ? `${formatNumber(summary.liked)} sur ${formatNumber(summary.votes)} · dont ${formatNumber(summary.distribution['3'])} « J'ai adoré »`
                  : 'aucun avis sur la période'
              }
            />
            <KpiCard
              label="Avis reçus"
              icon={MessageSquareHeart}
              loading={isLoading}
              value={formatNumber(summary?.votes)}
              hint={`${formatNumber(summary?.with_dish)} ${(summary?.with_dish ?? 0) > 1 ? 'précisent' : 'précise'} le plat`}
            />
            <KpiCard
              label="Participation"
              icon={Users}
              loading={isLoading}
              value={formatPercent(summary?.participation_rate)}
              hint={
                silentSites > 0 && (settings?.site_count ?? 0) > 1
                  ? `${silentSites} ${plural(silentSites, 'site')} sur ${settings?.site_count} ne ${silentSites > 1 ? 'proposent' : 'propose'} pas le vote`
                  : 'des visiteurs de la page répondent'
              }
            />
            {isComparative && (
              <KpiCard
                label="Sites couverts"
                icon={Utensils}
                loading={isLoading}
                value={formatNumber(data?.by_site.filter((row) => row.votes > 0).length)}
                hint="ayant reçu au moins un avis"
              />
            )}
          </div>

          {!isLoading && voteOff && (
            <EmptyState
              icon={SmilePlus}
              title="Le vote n'est pas proposé"
              description={
                ownSite
                  ? "Une question à un tap s'affiche en fin de menu du jour, dès que le service commence. Les réponses sont anonymes et ne sont visibles que dans vos statistiques. Activez « Proposer le vote » dans l'onglet Satisfaction des réglages."
                  : 'Aucun site de ce périmètre ne propose le vote à ses visiteurs.'
              }
              action={
                ownSite ? (
                  <Button asChild variant="outline" size="sm">
                    <Link to={sitePath(site, '/settings/reviews')}>Ouvrir les réglages</Link>
                  </Button>
                ) : undefined
              }
            />
          )}

          {isLoading && <Skeleton className="h-64 rounded-xl" />}

          {!isLoading && !voteOff && !hasVotes && (
            <EmptyState
              illustration={<ReviewsIllustration />}
              title="Pas encore d'avis"
              description={
                site
                  ? "Posez l'affiche du vote sur les tables\u00a0: son QR code ouvre directement la question."
                  : 'Les avis paraîtront ici dès les premiers votes des étudiants.'
              }
              action={
                site &&
                settings && (
                  <Button asChild>
                    <a href="#poster">Imprimer l'affiche</a>
                  </Button>
                )
              }
            />
          )}

          {!isLoading && settings && !voteOff && (
            <PosterCard firstSignal={settings.first_signal_votes} solid={settings.solid_votes} />
          )}

          {!isLoading && data && hasVotes && (
            <>
              <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      {SERIES_TITLES[data.granularity]}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Barres : nombre d'avis, en vert ceux qui ont aimé.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <SatisfactionTrendChart series={data.series} granularity={data.granularity} />
                  </div>
                </div>
                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    Répartition des réponses
                  </h2>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <RatingDistribution
                      counts={data.summary.distribution}
                      presetId={data.settings.icon_preset ?? undefined}
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">Les plats notés</h2>
                  <p className="text-xs text-muted-foreground">
                    {isComparative
                      ? 'Classés par part ajustée : un plat avec peu d’avis reste près de la moyenne de son site.'
                      : `Classés par part ajustée : un plat avec peu d’avis reste près de la moyenne du site (${formatPercent(summary?.share)}).`}
                  </p>
                </div>
                {dishes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {settings?.dish_question === false
                      ? "La question du plat n'est pas posée : aucune catégorie n'est cochée dans les réglages."
                      : 'Aucun avis ne précise encore de plat.'}
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {watched.length === 0
                        ? 'À surveiller : aucun plat pour l’instant.'
                        : `À surveiller : ${watched.map((dish) => dish.name).join(', ')}, nettement en dessous de la moyenne.`}
                    </p>
                    <div className="rounded-xl border border-border bg-card p-4 lg:hidden">
                      <DishList rows={dishes} onDishClick={onDishClick} />
                    </div>
                    <div className="hidden lg:block">
                      <DataTable
                        rows={dishes}
                        columns={dishColumns(isComparative)}
                        rowKey={(row) => `${row.site}-${row.dish_id}`}
                        defaultSortKey="adjusted"
                        minWidthClassName="min-w-[560px]"
                        onRowClick={onDishClick}
                      />
                    </div>
                  </>
                )}
              </section>

              {isComparative && (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">Comparaison des sites</h2>
                  <DataTable
                    rows={data.by_site}
                    columns={SITE_COLUMNS}
                    rowKey={(row) => row.site}
                    defaultSortKey="share"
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
