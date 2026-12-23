import * as Sentry from '@sentry/react';

/** The links whose token opens an account or a subscription, in the pages and in the API. */
const LINK_TOKEN =
  /\/(activate|reset-password|unsubscribe|check-activation|check-reset|weekly-emails)\/[^/?#"\\\s]+/g;

function withoutLinkTokens(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  const { request, breadcrumbs, exception } = event;
  const text = JSON.stringify({ request, breadcrumbs, exception });
  return { ...event, ...JSON.parse(text.replace(LINK_TOKEN, '/$1/[token]')) };
}

/** Off unless the deployment sets `SENTRY_DSN`. */
export function initErrorReporting() {
  const { SENTRY_DSN, SENTRY_ENVIRONMENT } = window.__RUNTIME_CONFIG__ ?? {};
  if (!SENTRY_DSN) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT ?? 'production',
    tracesSampleRate: 0,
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
