import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_URL } from '../runtime-config';
import { isConfirmationRequired } from './errors';
import { csrfToken, endSession, forgetConfirmation, signalWrite } from './session';

export const PUBLIC_API_TIMEOUT_MS = 20000;

const WRITES = new Set(['post', 'put', 'patch', 'delete']);

export const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = WRITES.has(config.method ?? '') ? csrfToken() : null;
  if (token) config.headers['X-CSRF-TOKEN'] = token;
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (WRITES.has(response.config.method ?? '')) signalWrite();
    return response;
  },
  (error: AxiosError) => {
    const request = error.config as InternalAxiosRequestConfig;

    // These run before a session exists: their 401 says nothing of one.
    const isAuthEndpoint =
      request.url?.includes('/auth/login') ||
      request.url?.includes('/auth/activate') ||
      request.url?.includes('/auth/mfa/verify') ||
      request.url?.includes('/auth/passkey/login') ||
      request.url?.includes('/auth/passkey/setup') ||
      request.url?.includes('/auth/reset-password') ||
      request.url?.includes('/auth/passkey/reset-password') ||
      request.url?.includes('/auth/session-transfer/validate');

    if (isAuthEndpoint) {
      return Promise.reject(error);
    }

    if (isConfirmationRequired(error)) forgetConfirmation();
    // On a session route, 401 only ever speaks of the session.
    if (error.response?.status === 401) endSession();
    return Promise.reject(error);
  }
);

// No session: a public page must neither read as a member, drafts
// included, nor send a visitor to the login. Only `fetch` can leave out the cookies
// of a request to the same origin.
export const publicAxios = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  adapter: 'fetch',
  withCredentials: false,
});

export const UPLOAD = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 30_000 };

export function fileForm(file: File, fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.append('file', file);
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return form;
}

export interface OrgRef {
  org: string;
}

export interface SiteRef extends OrgRef {
  site: string;
}

export function orgPath({ org }: OrgRef): string {
  return `/orgs/${encodeURIComponent(org)}`;
}

export function sitePath({ org, site }: SiteRef): string {
  return `${orgPath({ org })}/sites/${encodeURIComponent(site)}`;
}

export function scopePath(ref: OrgRef | SiteRef): string {
  return 'site' in ref ? sitePath(ref) : orgPath(ref);
}
