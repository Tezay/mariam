import { useEffect, type ReactNode } from 'react';
import { Check, Flame } from 'lucide-react';
import type { Streak } from '@/lib/vote-streak';
import { cn } from '@/lib/utils';
import { burst } from '@/lib/celebrate';
import { voteCopy } from './vote-copy';

const WEEKDAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });

export function StreakBadge({ count }: { count: number }) {
  return (
    <span
      title={`${count} repas notés à la suite`}
      className="flex shrink-0 items-center gap-1 rounded-full bg-[#F5A524]/15 px-2.5 py-1 text-sm font-bold tabular-nums text-site-text"
    >
      <Flame aria-hidden className="h-4 w-4 fill-[#F5A524] text-[#F5A524]" />
      {count}
      <span className="sr-only">repas notés à la suite</span>
    </span>
  );
}

export function StreakSummary({
  streak,
  today,
  animate,
  milestone,
}: {
  streak: Streak;
  today: string;
  animate: boolean;
  milestone: boolean;
}) {
  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => burst(null, 'stars'), 450);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  const { count, days } = streak;
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5A524]/15',
            animate && 'vote-pop'
          )}
        >
          <Flame
            aria-hidden
            className="vote-flicker h-8 w-8 fill-[#F5A524] text-[#F5A524]"
            strokeWidth={1.5}
          />
        </span>
        <div className="text-left">
          <p className="flex items-baseline gap-1.5">
            <Count value={count} animate={animate} />
            <span className="text-base font-bold">repas notés</span>
          </p>
          <p className="text-sm text-site-subtle">à la suite. {voteCopy.streak(count, today)}</p>
        </div>
      </div>

      <ol className="flex w-full max-w-xs items-start" aria-label="Vos derniers jours de service">
        {days.map((day, index) => {
          const isToday = day.date === today;
          const joined = index > 0 && day.linked && days[index - 1].linked;
          return (
            <li key={day.date} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="relative flex w-full justify-center">
                {index > 0 && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute right-1/2 top-1/2 h-1 w-full -translate-y-1/2 rounded-full',
                      joined ? 'bg-[#F5A524]/45' : 'bg-site-line'
                    )}
                  />
                )}
                {index > 0 && joined && isToday && animate && (
                  <span
                    aria-hidden
                    className="vote-draw absolute right-1/2 top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-[#F5A524]"
                  />
                )}
                <DayMark voted={day.voted} today={isToday} animate={animate && isToday} />
              </div>
              <span
                className={cn(
                  'text-[0.6875rem] font-medium',
                  isToday ? 'text-site-text' : 'text-site-subtle'
                )}
              >
                {isToday ? 'auj.' : WEEKDAY.format(new Date(`${day.date}T12:00:00Z`))}
              </span>
              <span className="sr-only">{day.voted ? 'noté' : 'pas noté'}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function DayMark({ voted, today, animate }: { voted: boolean; today: boolean; animate: boolean }) {
  if (!voted) {
    return (
      <span className="relative z-10 h-8 w-8 rounded-full border-2 border-dashed border-site-line bg-site-surface" />
    );
  }
  if (!today) {
    return (
      <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-site-surface">
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[#F5A524]/20 text-[#C97D00]">
          <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
        </span>
      </span>
    );
  }
  return (
    <Ember animate={animate} className="h-8 w-8">
      <Flame aria-hidden className="h-4 w-4 fill-current" />
    </Ember>
  );
}

export function Ember({
  animate,
  className,
  children,
}: {
  animate: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <span className={cn('relative z-10 flex items-center justify-center', className)}>
      {animate && (
        <>
          <span
            aria-hidden
            className="vote-wave absolute inset-0 rounded-full border-2 border-[#F5A524]"
          />
          <svg aria-hidden viewBox="0 0 32 32" className="absolute inset-0 -rotate-90">
            <circle
              cx="16"
              cy="16"
              r="14.5"
              fill="none"
              stroke="#F5A524"
              strokeWidth="3"
              pathLength={1}
              className="vote-ring"
            />
          </svg>
        </>
      )}
      <span className={cn('absolute inset-0 rounded-full bg-[#F5A524]', animate && 'vote-fill')} />
      <span
        style={animate ? { animationDelay: '850ms' } : undefined}
        className={cn('relative text-[#4A2E00]', animate && 'vote-pop')}
      >
        {children}
      </span>
    </span>
  );
}

function Count({ value, animate }: { value: number; animate: boolean }) {
  const className = 'text-4xl font-extrabold tabular-nums leading-none tracking-tight';
  if (!animate) return <span className={className}>{value}</span>;
  return (
    <span className="relative inline-flex overflow-hidden">
      <span
        aria-hidden
        className={cn(className, 'vote-leave absolute inset-0 motion-reduce:hidden')}
      >
        {value - 1}
      </span>
      <span style={{ animationDelay: '200ms' }} className={cn(className, 'vote-rise')}>
        {value}
      </span>
    </span>
  );
}
