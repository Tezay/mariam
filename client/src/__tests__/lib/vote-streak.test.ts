import { afterEach, describe, expect, it } from 'vitest';
import { readVoteDays, recordVoteDay, streakOf } from '@/lib/vote-streak';

const SERVED = ['2026-12-07', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01'];

afterEach(() => localStorage.clear());

describe('streakOf', () => {
  it('counts the votes over the days the site served, weekends aside', () => {
    const streak = streakOf(['2026-12-07', '2026-12-04', '2026-12-03'], SERVED, '2026-12-07');

    expect(streak.count).toBe(3);
  });

  it('forgives one missed day between two votes', () => {
    expect(streakOf(['2026-12-07', '2026-12-03', '2026-12-01'], SERVED, '2026-12-07').count).toBe(
      3
    );
  });

  it('ends at the second missed day in a row', () => {
    const streak = streakOf(['2026-12-07', '2026-12-02', '2026-12-01'], SERVED, '2026-12-07');

    expect(streak.count).toBe(1);
    expect(streak.days.map((day) => day.linked)).toEqual([false, false, false, false, true]);
  });

  it('neither counts nor breaks on today before the vote', () => {
    expect(streakOf(['2026-12-04', '2026-12-03'], SERVED, '2026-12-07').count).toBe(2);
  });

  it('counts a vote cast where this site did not serve', () => {
    expect(streakOf(['2026-12-07', '2026-12-05', '2026-12-04'], SERVED, '2026-12-07').count).toBe(
      3
    );
  });
});

describe('the vote days', () => {
  it('are kept once each, latest first', () => {
    recordVoteDay('2026-12-03');
    recordVoteDay('2026-12-04');
    recordVoteDay('2026-12-04');

    expect(readVoteDays()).toEqual(['2026-12-04', '2026-12-03']);
  });
});
