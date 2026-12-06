const KEY = 'mariam-vote-days';
const KEPT = 120;
const SHOWN = 5;
export const MILESTONES = [5, 10, 20, 50];

export interface StreakDay {
  date: string;
  voted: boolean;
  /** Within the series: a single missed day between two votes keeps it going. */
  linked: boolean;
}

export interface Streak {
  count: number;
  days: StreakDay[];
}

export function readVoteDays(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((day) => typeof day === 'string') : [];
  } catch {
    return [];
  }
}

export function recordVoteDay(day: string): string[] {
  const days = [...new Set([day, ...readVoteDays()])].sort().reverse().slice(0, KEPT);
  try {
    localStorage.setItem(KEY, JSON.stringify(days));
  } catch {
    // Private browsing may refuse it: the series then lasts as long as the page.
  }
  return days;
}

/**
 * Votes in a row over the days the site served, read from today backwards; a
 * day without a vote is forgiven once, the second in a row ends the series.
 * Today, not yet voted, neither counts nor breaks it.
 */
export function streakOf(voted: string[], serviceDays: string[], today: string): Streak {
  const votes = new Set(voted);
  const days = [...new Set([...serviceDays, ...voted])]
    .filter((day) => day <= today)
    .sort()
    .reverse();

  let count = 0;
  let missed = 0;
  let end = days.length;
  for (const [index, day] of days.entries()) {
    if (votes.has(day)) {
      count += 1;
      missed = 0;
    } else if (day !== today) {
      missed += 1;
      if (missed > 1) {
        end = index - 1;
        break;
      }
    }
  }

  return {
    count,
    days: days
      .slice(0, SHOWN)
      .map((date, index) => ({ date, voted: votes.has(date), linked: index < end }))
      .reverse(),
  };
}
