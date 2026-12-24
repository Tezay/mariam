import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFrenchDay } from '@/lib/french-day';

describe('parseFrenchDay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Already Thursday the 24th in Paris, still the 23rd in UTC.
    vi.setSystemTime(new Date('2026-12-23T23:30:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ["aujourd'hui", '2026-12-24'],
    ['Demain', '2026-12-25'],
    ['jeudi', '2026-12-31'],
    ['vendredi', '2026-12-25'],
    ['23 juin', '2026-06-23'],
    ['15 août', '2026-08-15'],
    ['1er fevrier 2027', '2027-02-01'],
  ])('reads « %s »', (text, day) => {
    expect(parseFrenchDay(text)).toBe(day);
  });

  it.each(['31 février', '0 mars', '12 brumaire', 'pâtes'])('refuses « %s »', (text) => {
    expect(parseFrenchDay(text)).toBeNull();
  });
});
