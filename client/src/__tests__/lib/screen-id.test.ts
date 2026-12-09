import { afterEach, describe, expect, it, vi } from 'vitest';
import { screenId } from '@/pages/public/tv/screen-id';

const DAY = 24 * 3600 * 1000;

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("a display's screen id", () => {
  it('stays the same from one load to the next', () => {
    const first = screenId(0);

    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(screenId(200 * DAY)).toBe(first);
  });

  it('is renewed within thirteen months', () => {
    const first = screenId(0);

    expect(screenId(366 * DAY)).not.toBe(first);
  });

  it('is left out where the device refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(screenId()).toBeNull();
  });
});
