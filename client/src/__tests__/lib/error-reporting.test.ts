import * as Sentry from '@sentry/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initErrorReporting } from '@/lib/error-reporting';

const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));

beforeEach(() => {
  vi.stubGlobal('fetch', sent);
  window.__RUNTIME_CONFIG__ = { SENTRY_DSN: 'https://key@errors.example.test/1' };
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://app.example.test/referer-page');
});

afterEach(async () => {
  await Sentry.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

it('reports an error without the token of a link, the query or the previous page', async () => {
  initErrorReporting();
  window.history.pushState({}, '', '/activate/link-token?transfer=query-value');
  await fetch('/v1/auth/check-reset/link-token');

  Sentry.captureException(new Error('crash'));
  await Sentry.flush();

  const report = sent.mock.calls
    .filter(([url]) => String(url).startsWith('https://errors.example.test/'))
    .map(([, init]) => String(init?.body))
    .join('\n');
  expect(report).toContain('"crash"');
  expect(report).toContain('/activate/[token]');
  expect(report).toContain('/check-reset/[token]');
  for (const value of ['link-token', 'query-value', 'referer-page', 'infer_ip":"auto']) {
    expect(report).not.toContain(value);
  }
});
