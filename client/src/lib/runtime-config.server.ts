import { GEOCODING_ORIGIN } from './api/geocoding';
import type { FooterLinks, MapTiles } from './runtime-config';

type Env = Record<string, string | undefined>;

// Rendered as links: only https keeps a javascript: address out of the pages.
function httpsUrl(value: string | undefined): string {
  const url = value?.trim() ?? '';
  return url.startsWith('https://') ? url : '';
}

// Served to every browser at /config.js: no secret belongs here.
export function publicRuntimeConfig(env: Env = process.env) {
  return {
    API_URL: env.API_URL || '/v1',
    APP_VERSION: env.APP_VERSION || 'dev',
    PUBLIC_URL: (env.PUBLIC_URL || '').replace(/\/+$/, ''),
    UMAMI_SCRIPT_URL: env.UMAMI_SCRIPT_URL || '',
    UMAMI_WEBSITE_ID: env.UMAMI_WEBSITE_ID || '',
    SENTRY_DSN: env.SENTRY_DSN || '',
    SENTRY_ENVIRONMENT:
      env.SENTRY_ENVIRONMENT || (env.NODE_ENV === 'production' ? 'production' : 'development'),
    SUPPORT_EMAIL: supportEmail(env),
    STATUS_PAGE_URL: httpsUrl(env.STATUS_PAGE_URL),
    TERMS_URL: httpsUrl(env.TERMS_URL),
    DPA_URL: httpsUrl(env.DPA_URL),
    API_TERMS_URL: httpsUrl(env.API_TERMS_URL),
    SOURCE_LICENSE_URL: httpsUrl(env.SOURCE_LICENSE_URL),
    LEGAL_NOTICE_URL: legalNoticeUrl(env),
    OPERATOR_NAME: operatorName(env),
  };
}

export function supportEmail(env: Env = process.env): string {
  return env.SUPPORT_EMAIL?.trim() ?? '';
}

export function legalNoticeUrl(env: Env = process.env): string {
  return httpsUrl(env.LEGAL_NOTICE_URL);
}

export function footerLinks(env: Env = process.env): FooterLinks {
  return { legalNotice: legalNoticeUrl(env), accessibility: httpsUrl(env.ACCESSIBILITY_URL) };
}

export function operatorName(env: Env = process.env): string {
  return env.OPERATOR_NAME?.trim() ?? '';
}

export function reportsErrors(env: Env = process.env): boolean {
  return Boolean(env.SENTRY_DSN);
}

export function runtimeConfigScript(env: Env = process.env): string {
  return `window.__RUNTIME_CONFIG__ = ${JSON.stringify(publicRuntimeConfig(env))};\n`;
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export function contentSecurityPolicy(
  nonce: string,
  env: Env = process.env,
  { framable = false }: { framable?: boolean } = {}
): string {
  const config = publicRuntimeConfig(env);
  const umami = originOf(config.UMAMI_SCRIPT_URL);
  const scripts = ["'self'", `'nonce-${nonce}'`, umami];
  const connections = [
    "'self'",
    GEOCODING_ORIGIN,
    originOf(config.API_URL),
    umami,
    originOf(config.SENTRY_DSN),
  ];
  return [
    "default-src 'self'",
    `script-src ${scripts.filter(Boolean).join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src ${connections.filter(Boolean).join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    // Left out rather than `*`, which leaves out a page opened from a local file, as some
    // signage players do.
    ...(framable ? [] : ["frame-ancestors 'self'"]),
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function mapTiles(env: Env = process.env): MapTiles | null {
  const url = env.MAP_TILE_URL?.trim();
  return url ? { url, attribution: env.MAP_TILE_ATTRIBUTION?.trim() ?? '' } : null;
}
