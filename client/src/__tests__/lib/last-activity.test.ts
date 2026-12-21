import { describe, expect, it } from 'vitest';
import { lastActivity } from '@/lib/last-activity';

const TODAY = '2026-12-21';

describe('the last activity of an account', () => {
  it.each([
    [null, 'Jamais'],
    ['2026-12-21', "Aujourd'hui"],
    ['2026-12-20', 'Hier'],
    ['2026-09-12', '12 septembre'],
    ['2025-12-01', '1er décembre 2025'],
  ])('reads %s as %s', (day, label) => {
    expect(lastActivity(day, TODAY)).toBe(label);
  });

  it('counts yesterday across a new year', () => {
    expect(lastActivity('2026-12-31', '2027-01-01')).toBe('Hier');
  });
});
