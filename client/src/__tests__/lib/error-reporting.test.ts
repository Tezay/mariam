import * as Sentry from '@sentry/react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { initErrorReporting } from '@/lib/error-reporting';

const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));

// The SDK wraps the first `fetch` it finds, once.
beforeAll(() => {
  vi.stubGlobal('fetch', sent);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  window.__RUNTIME_CONFIG__ = {
    SENTRY_DSN: 'https://key@errors.example.test/1',
    APP_VERSION: '9.9.9',
  };
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://app.example.test/referer-page');
});

afterEach(async () => {
  await Sentry.close();
  vi.restoreAllMocks();
  sent.mockClear();
  document.body.replaceChildren();
  window.history.replaceState({}, '', '/');
});

function reports() {
  return sent.mock.calls
    .filter(([url]) => String(url).startsWith('https://errors.example.test/'))
    .map(([, init]) => String(init?.body))
    .join('\n');
}

it('sends nothing while no error happens', async () => {
  initErrorReporting();
  window.history.pushState({}, '', '/demo');
  await new Promise((resolve) => setTimeout(resolve, 50));
  await Sentry.flush();

  expect(reports()).toBe('');
});

it('reports the release, without the label of the buttons pressed', async () => {
  initErrorReporting();
  const button = document.createElement('button');
  button.setAttribute('aria-label', 'Retirer Chez Demo de mes restaurants');
  document.body.append(button);
  button.click();

  Sentry.captureException(new Error('crash'));
  await Sentry.flush();

  expect(reports()).toContain('"release":"9.9.9"');
  expect(reports()).not.toContain('Chez Demo');
});

it('reports an error without the token of a link, the query or the previous page', async () => {
  initErrorReporting();
  window.history.pushState({}, '', '/activate/link-token?transfer=query-value');
  window.history.pushState({}, '', '/reset-password#link-token');
  await fetch('/v1/weekly-emails/link-token/unsubscribe');

  Sentry.captureException(new Error('crash'));
  await Sentry.flush();

  const report = reports();
  expect(report).toContain('"crash"');
  expect(report).toContain('/activate/[token]');
  expect(report).toContain('/weekly-emails/[token]');
  for (const value of ['link-token', 'query-value', 'referer-page', 'infer_ip":"auto']) {
    expect(report).not.toContain(value);
  }
});
