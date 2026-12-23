import * as Sentry from '@sentry/react';

// Each of these tokens is enough to act for the person it was sent to.
const LINK_TOKEN =
  /\/(activate|reset-password|unsubscribe|check-activation|check-reset|weekly-emails)\/[^/?#"\\\s]+/g;

function withoutLinkTokens(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  const { request, breadcrumbs, exception } = event;
  const text = JSON.stringify({ request, breadcrumbs, exception });
  return { ...event, ...JSON.parse(text.replace(LINK_TOKEN, '/$1/[token]')) };
}

export function initErrorReporting() {
  const { SENTRY_DSN, SENTRY_ENVIRONMENT, APP_VERSION } = window.__RUNTIME_CONFIG__ ?? {};
  if (!SENTRY_DSN) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT ?? 'production',
    release: APP_VERSION,
    tracesSampleRate: 0,
    // A session is sent on every page view, error or not. The label of a pressed button may
    // name a device, or a favourite restaurant.
    integrations: (defaults) => [
      ...defaults.filter(({ name }) => name !== 'BrowserSession'),
      Sentry.breadcrumbsIntegration({ dom: false }),
    ],
    // Every category left out is collected.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    beforeSend: withoutLinkTokens,
  });
}
