import { publicAxios, PUBLIC_API_TIMEOUT_MS } from './client';
import type { components } from './schema.gen';

export type Serving = components['schemas']['Serving'];
export type ServingList = components['schemas']['ServingList'];

export const servingsApi = {
  search: async (query: URLSearchParams, signal?: AbortSignal): Promise<ServingList> =>
    (await publicAxios.get(`/servings?${query}`, { timeout: PUBLIC_API_TIMEOUT_MS, signal })).data,
};
