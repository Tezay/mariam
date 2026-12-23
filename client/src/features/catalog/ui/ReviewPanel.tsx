import { Link } from 'react-router';
import { MessageSquareOff, Trophy } from 'lucide-react';
import type { DishSatisfaction } from '@/lib/api/dishes';
import { RatingDistribution } from '@/features/analytics/ui/RatingDistribution';
import { SatisfactionTrendChart } from '@/features/analytics/ui/charts/SatisfactionTrendChart';
import { formatNumber, formatPercent, formatPoints, plural } from '@/features/analytics/format';
import { ReliabilityBadge } from '@/features/rating/ReliabilityBadge';
import { ADJUSTED_HINT } from '@/features/rating/reading';

/** Why a dish shows no rating. The three cases call for different wording. */
type Reason = 'disabled' | 'not-votable' | 'none-yet';

function reasonFor(satisfaction: DishSatisfaction): Reason | null {
  if (!satisfaction.enabled) return 'disabled';
  if (!satisfaction.votable) return 'not-votable';
  if (satisfaction.votes === 0) return 'none-yet';
  return null;
}

function formatGap(gap: number): string {
  return gap === 0 ? 'dans la moyenne' : `${formatPoints(gap)} par rapport à la moyenne`;
}

const MESSAGES: Record<Reason, string> = {
  disabled: 'Le vote n’est pas proposé sur ce site.',
  'not-votable': 'La catégorie de ce plat n’est pas proposée au vote.',
  'none-yet': 'Aucun avis pour le moment.',
};

export function ReviewUnavailable({
  reason,
  settingsPath,
}: {
  reason: Reason;
  settingsPath?: string;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <MessageSquareOff className="h-4 w-4 shrink-0" />
      {MESSAGES[reason]}
      {settingsPath && reason !== 'none-yet' && (
        <Link to={settingsPath} className="text-primary underline">
          Régler la satisfaction
        </Link>
      )}
    </p>
  );
}

export function ReviewPanel({
  satisfaction,
  settingsPath,
}: {
  satisfaction: DishSatisfaction;
  settingsPath?: string;
}) {
  const reason = reasonFor(satisfaction);
  if (reason) {
    return <ReviewUnavailable reason={reason} settingsPath={settingsPath} />;
  }

  const trend = satisfaction.series.filter((point) => point.votes > 0);
  const standing = satisfaction.standing;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span
            title={ADJUSTED_HINT}
            className="text-[1.625rem] font-bold tabular-nums leading-none text-foreground"
          >
            {formatPercent(satisfaction.adjusted)}
          </span>
          <span className="text-sm text-muted-foreground">
            ont aimé · {formatNumber(satisfaction.votes)} {plural(satisfaction.votes, 'avis')}
          </span>
          <ReliabilityBadge value={satisfaction.reliability} className="self-center" />
        </div>
        {standing && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {standing.rank}
              {standing.rank === 1 ? 'er' : 'e'} sur {standing.rated_in_category} plats notés de sa
              catégorie
            </span>
            <span aria-hidden>·</span>
            <span className="text-foreground">{formatGap(standing.gap_to_average)}</span>
          </p>
        )}
      </div>

      <RatingDistribution counts={satisfaction.distribution} presetId={satisfaction.icon_preset} />

      {trend.length > 1 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Au fil des services
          </p>
          <SatisfactionTrendChart series={trend} />
        </div>
      )}
    </div>
  );
}
