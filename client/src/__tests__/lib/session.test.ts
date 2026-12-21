import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  confirmedUntil,
  csrfToken,
  endSession,
  forgetConfirmation,
  hasSession,
  onSessionChange,
  onSessionEnd,
  setConfirmation,
} from '@/lib/api/session';
import { stubCookies, stubLocalStorage } from '../session-fixtures';

const NOW = Date.parse('2026-10-06T10:00:00Z');
const TEN_MINUTES = 10 * 60 * 1000;

beforeEach(() => {
  stubLocalStorage();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  stubCookies('');
});

describe('the session cookies', () => {
  it('give the page their CSRF value only', () => {
    stubCookies('mariam-theme=dark; __Host-csrf=a%2Bb');

    expect(csrfToken()).toBe('a+b');
    expect(hasSession()).toBe(true);
  });

  it('say there is no session without the CSRF one', () => {
    stubCookies('mariam-theme=dark; __Host-csrf-access=a');

    expect(hasSession()).toBe(false);
  });
});

describe('confirmation deadline', () => {
  it('runs on this device for the seconds the server grants', () => {
    setConfirmation(600);

    expect(confirmedUntil()).toBe(NOW + TEN_MINUTES);
  });

  it('ends with an unconfirmed session', () => {
    setConfirmation(600);

    setConfirmation(0);

    expect(confirmedUntil()).toBe(0);
  });

  it('can be forgotten while the session goes on', () => {
    setConfirmation(600);
    const changed = vi.fn();
    const ended = vi.fn();
    const stops = [onSessionChange(changed), onSessionEnd(ended)];

    forgetConfirmation();
    stops.forEach((stop) => stop());

    expect(confirmedUntil()).toBe(0);
    expect([changed.mock.calls.length, ended.mock.calls.length]).toEqual([1, 0]);
  });

  it('ends with the session', () => {
    setConfirmation(600);
    const ended = vi.fn();
    const stop = onSessionEnd(ended);

    endSession();
    stop();

    expect(confirmedUntil()).toBe(0);
    expect(ended).toHaveBeenCalledTimes(1);
  });
});
