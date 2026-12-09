import { useState } from 'react';
import { RATING_LEVELS, type RatingPreset, type RatingValue } from '@/features/rating/scale';
import { RatingIcons } from '@/features/rating/RatingIcons';
import { cn } from '@/lib/utils';
import { StreakBadge } from './VoteStreak';
import { voteCopy } from './vote-copy';

export const VOTE_CARD =
  'mx-4 mb-6 overflow-hidden rounded-3xl border border-site-line bg-site-surface p-5 lg:mx-0 lg:mb-0 lg:border-transparent lg:bg-site-raised lg:p-6';

/** The question of the meal: the card on the public page, and its preview in the settings. */
export function RatingStep({
  today,
  preset,
  current,
  series,
  disabled,
  onRate,
}: {
  today: string;
  preset: RatingPreset;
  current: RatingValue | null;
  series: number | null;
  disabled: boolean;
  onRate: (rating: RatingValue, tile: HTMLElement) => void;
}) {
  const [picked, setPicked] = useState<RatingValue | null>(null);
  const shown = picked ?? current;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold leading-snug">{voteCopy.question(today)}</h2>
          <p className="mt-1 text-sm text-site-subtle">{voteCopy.invitation(today)}</p>
        </div>
        {series !== null && <StreakBadge count={series} />}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {RATING_LEVELS.map((level) => (
          <button
            key={level.value}
            type="button"
            disabled={disabled}
            aria-pressed={shown === level.value}
            onClick={(event) => {
              setPicked(level.value);
              onRate(level.value, event.currentTarget);
            }}
            style={
              shown === level.value
                ? {
                    borderColor: level.color,
                    backgroundColor: `color-mix(in srgb, ${level.color} 14%, transparent)`,
                  }
                : undefined
            }
            className={cn(
              'flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl border-2 px-2 py-3 transition-all active:scale-[0.95] disabled:cursor-wait',
              shown === level.value
                ? 'text-site-text shadow-sm'
                : 'border-site-line bg-site-raised text-site-subtle hover:-translate-y-0.5 hover:border-site-subtle hover:text-site-text lg:bg-site-surface'
            )}
          >
            <span
              style={{ color: level.color }}
              className={cn(shown === level.value && 'vote-pop')}
            >
              <RatingIcons preset={preset} value={level.value} className="h-8 w-8" />
            </span>
            <span className="text-center text-xs font-semibold leading-tight">{level.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
