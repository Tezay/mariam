import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowDown, Check, Pencil } from 'lucide-react';
import { getApiErrorMessage } from '@/lib/api/errors';
import { menusApi, type VoteDishGroup, type VoteState } from '@/lib/api/menus';
import { getCategoryColor, type CategoryColor } from '@/lib/category-colors';
import { parisToday } from '@/lib/date-utils';
import { getDeviceId } from '@/lib/device-id';
import { deviceFingerprint } from '@/lib/device-fingerprint';
import { readVoteDays, recordVoteDay, streakOf, MILESTONES } from '@/lib/vote-streak';
import {
  RATING_LEVELS,
  ratingPreset,
  type RatingPreset,
  type RatingValue,
} from '@/features/rating/scale';
import { RatingIcons } from '@/features/rating/RatingIcons';
import { cn } from '@/lib/utils';
import type { DisplayCategory, MenuItemData } from '../menu-types';
import { ItemCard } from './ItemCard';
import { menuColors } from './menu-colors';
import { burst } from './celebrate';
import { Ember, StreakBadge, StreakSummary } from './VoteStreak';
import { voteCopy } from './vote-copy';

/**
 * Rating card for today's menu.
 *
 * An unreachable API hides the card rather than surfacing an error: a student
 * came to read the menu, and a broken counter must never get in the way. A
 * refusal is different — it is the guard working, and it is explained.
 */
export function VoteCard({
  org,
  siteSlug,
  iconPreset,
  categories,
}: {
  org: string;
  siteSlug: string;
  iconPreset: string;
  /** Today's menu, whose cards the dish question repeats. */
  categories: DisplayCategory[];
}) {
  const today = parisToday();
  const card = useRef<HTMLElement>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [state, setState] = useState<VoteState | null>(null);
  const [voteDays, setVoteDays] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [dishesDone, setDishesDone] = useState(false);
  // The series animates when it is earned here, not when the page reloads it.
  const [earned, setEarned] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getDeviceId();
        if (!token) throw new Error('no device token');
        const next = await menusApi.getVote({ org, site: siteSlug }, today, token);
        if (cancelled) return;
        setDeviceId(token);
        setState(next);
        setVoteDays(next.vote ? recordVoteDay(today) : readVoteDays());
        setDishesDone(next.vote !== null && next.vote.dish_ids.length > 0);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [org, siteSlug, today]);

  const submit = useCallback(
    async (rating: RatingValue, dishIds: number[]) => {
      if (!deviceId) return false;
      setPending(true);
      try {
        const fingerprint = await deviceFingerprint();
        const vote = await menusApi.putVote({ org, site: siteSlug }, today, deviceId, {
          rating,
          dish_ids: dishIds,
          fingerprint,
        });
        setState((previous) => (previous ? { ...previous, vote } : previous));
        return true;
      } catch (error) {
        const status = (error as { response?: { status: number } }).response?.status;
        if (status && status !== 500) {
          setRefusal(getApiErrorMessage(error, 'Votre avis n’a pas pu être enregistré.'));
        } else {
          setFailed(true);
        }
        return false;
      } finally {
        setPending(false);
      }
    },
    [deviceId, org, siteSlug, today]
  );

  if (failed || !state?.voting_open) return null;

  if (refusal) {
    return (
      <section className={CARD}>
        <p className="text-center text-sm text-site-subtle">{refusal}</p>
      </section>
    );
  }

  const vote = state.vote;
  const groups = state.dish_groups;
  // A dish the site stopped offering must not be resent: the server would
  // refuse the whole vote, including a simple change of rating.
  const offered = new Set(groups.flatMap((group) => group.dishes.map((dish) => dish.id)));
  const chosen = (vote?.dish_ids ?? []).filter((id) => offered.has(id));
  const preset = ratingPreset(iconPreset);
  const streak = streakOf(voteDays, state.service_days, today);
  const step =
    vote === null || editing ? 'rate' : groups.length > 0 && !dishesDone ? 'dish' : 'done';

  const rate = async (rating: RatingValue, tile: HTMLElement) => {
    const first = vote === null;
    if (first) burst(tile);
    if (!(await submit(rating, chosen))) return;
    setEditing(false);
    if (first) {
      setVoteDays(recordVoteDay(today));
      setEarned(true);
    }
  };

  return (
    <>
      <section ref={card} aria-label="Votre avis sur le menu" className={CARD}>
        {step === 'rate' && (
          <RatingStep
            today={today}
            preset={preset}
            current={vote?.rating ?? null}
            series={vote === null && streak.count > 1 ? streak.count : null}
            disabled={pending}
            onRate={rate}
          />
        )}

        {step === 'dish' && vote && (
          <DishStep
            today={today}
            groups={groups}
            colors={menuColors(categories)}
            items={menuItemsByDish(categories)}
            chosen={chosen}
            disabled={pending}
            onPick={async (dishIds) => {
              if (!(await submit(vote.rating, dishIds))) return;
              if (groups.every((group) => group.dishes.some((dish) => dishIds.includes(dish.id)))) {
                window.setTimeout(() => setDishesDone(true), 650);
              }
            }}
            onSkip={() => setDishesDone(true)}
          />
        )}

        {step === 'done' && vote && (
          <div className="flex flex-col items-center gap-5 text-center">
            {streak.count > 1 ? (
              <StreakSummary
                streak={streak}
                today={today}
                animate={earned}
                milestone={earned && MILESTONES.includes(streak.count)}
              />
            ) : (
              <Ember animate={earned} className="h-12 w-12">
                <Check aria-hidden className="h-6 w-6" strokeWidth={3} />
              </Ember>
            )}
            <div
              className={cn(
                'flex w-full flex-col items-center gap-3',
                streak.count > 1 && 'border-t border-site-line pt-4'
              )}
            >
              <p className="text-sm font-semibold">{voteCopy.thanks(vote.rating, today)}</p>
              {chosen.length > 0 && (
                <ChosenDishes
                  dishes={groups.flatMap((group) =>
                    group.dishes
                      .filter((dish) => chosen.includes(dish.id))
                      .map((dish) => ({ dish, categoryId: group.category_id }))
                  )}
                  colors={menuColors(categories)}
                />
              )}
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setDishesDone(false);
                  setEarned(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-site-subtle transition-colors hover:bg-site-raised hover:text-site-text"
              >
                <Pencil aria-hidden className="h-3 w-3" />
                Modifier ma réponse
              </button>
            </div>
          </div>
        )}
      </section>

      {vote === null && <VoteNudge target={card} preset={preset} />}
    </>
  );
}

const CARD =
  'mx-4 mb-6 overflow-hidden rounded-3xl border border-site-line bg-site-surface p-5 lg:mx-0 lg:mb-0 lg:border-transparent lg:bg-site-raised lg:p-6';

function RatingStep({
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

/** A reminder of the answer, in the menu's colours but too small to pass for a button. */
function ChosenDishes({
  dishes,
  colors,
}: {
  dishes: { dish: VoteDishGroup['dishes'][number]; categoryId: number }[];
  colors: Map<number, CategoryColor>;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-xs text-site-subtle">
        {dishes.length > 1 ? 'Vos plats' : 'Votre plat'}
      </span>
      <ul className="flex flex-wrap justify-center gap-1.5">
        {dishes.map(({ dish, categoryId }) => {
          const color = colors.get(categoryId) ?? getCategoryColor(null, 0);
          return (
            <li
              key={dish.id}
              className="flex max-w-[16rem] items-center gap-1.5 rounded-lg py-1 pl-1 pr-2.5 text-xs font-semibold"
              style={{ backgroundColor: color.bg, color: color.label }}
            >
              {dish.image_url ? (
                <img src={dish.image_url} alt="" className="h-5 w-5 rounded-md object-cover" />
              ) : (
                <span aria-hidden className="w-0.5" />
              )}
              <span className="truncate">{dish.name}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function menuItemsByDish(categories: DisplayCategory[]): Map<number, MenuItemData> {
  const items = categories.flatMap((category) => [
    ...(category.items ?? []),
    ...(category.subcategories ?? []).flatMap((sub) => sub.items ?? []),
  ]);
  return new Map(items.flatMap((item) => (item.dish ? [[item.dish.id, item] as const] : [])));
}

function DishStep({
  today,
  groups,
  colors,
  items,
  chosen,
  disabled,
  onPick,
  onSkip,
}: {
  today: string;
  groups: VoteDishGroup[];
  colors: Map<number, CategoryColor>;
  items: Map<number, MenuItemData>;
  chosen: number[];
  disabled: boolean;
  onPick: (dishIds: number[]) => void;
  onSkip: () => void;
}) {
  // Shown as soon as it is tapped, before the server confirms it.
  const [picked, setPicked] = useState(chosen);
  const pick = (group: VoteDishGroup, dishId: number, tile: HTMLElement) => {
    const others = picked.filter((id) => !group.dishes.some((dish) => dish.id === id));
    const next = picked.includes(dishId) ? others : [...others, dishId];
    if (next.length > picked.length) burst(tile, 'hearts');
    setPicked(next);
    onPick(next);
  };

  return (
    <div className="vote-slide">
      <h2 className="text-lg font-bold leading-snug">{voteCopy.dishQuestion(today)}</h2>
      <p className="mt-1 text-sm text-site-subtle">{voteCopy.dishInvitation(today)}</p>
      {groups.map((group) => {
        const color = colors.get(group.category_id) ?? getCategoryColor(null, 0);
        const decided = group.dishes.some((dish) => picked.includes(dish.id));
        return (
          <div key={group.category_id} className="mt-5">
            {groups.length > 1 && (
              <p className="mb-2.5 text-xs font-semibold text-site-subtle">{group.label}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {group.dishes.map((dish) => (
                <div
                  key={dish.id}
                  className={cn(
                    'transition-opacity',
                    decided && !picked.includes(dish.id) && 'opacity-45',
                    disabled && 'pointer-events-none'
                  )}
                  onClickCapture={(event) =>
                    pick(group, dish.id, event.currentTarget as HTMLElement)
                  }
                >
                  <ItemCard
                    item={items.get(dish.id) ?? { dish: { ...dish, tags: [], certifications: [] } }}
                    categoryColor={color}
                    isHighlighted
                    imagePosition="left"
                    selected={picked.includes(dish.id)}
                    onTap={() => {}}
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onSkip}
          className="rounded-xl px-3 py-2 text-sm font-semibold text-site-subtle transition-colors hover:bg-site-raised hover:text-site-text"
        >
          {picked.length > 0 ? 'Terminer' : 'Passer'}
        </button>
      </div>
    </div>
  );
}

function VoteNudge({
  target,
  preset,
}: {
  target: RefObject<HTMLElement | null>;
  preset: RatingPreset;
}) {
  const [inView, setInView] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    // A card barely peeking above the bottom edge still goes unnoticed.
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.intersectionRatio >= 0.5),
      { threshold: [0, 0.5] }
    );
    observer.observe(element);
    const onScroll = () => setScrolled(window.scrollY > 240);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [target]);

  const shown = scrolled && !inView;
  return (
    <button
      type="button"
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      onClick={() => {
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
      }}
      className={cn(
        'fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-site-brand-solid py-2.5 pl-3.5 pr-3 text-sm font-semibold text-white shadow-lg shadow-black/20 transition-all duration-300',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
      )}
    >
      <RatingIcons preset={preset} value={2} className="h-4 w-4" />
      Votre avis sur ce menu
      <ArrowDown aria-hidden className="h-4 w-4 motion-safe:animate-bounce" />
    </button>
  );
}
