import { afterEach, describe, expect, it, vi } from 'vitest';
import { loader as homeLoader } from '@/pages/public/home-route';
import { loader as orgLoader } from '@/pages/public/org-route';

const EMPTY = { items: [], total_count: 0 };

function apiFailingOn(failing: string, answers: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes(failing)) return new Response(null, { status: 429 });
    const path = Object.keys(answers).find((end) => new URL(url).pathname.endsWith(end));
    return Response.json(path ? answers[path] : EMPTY);
  });
}

const org = { slug: 'crous', name: 'CROUS' };
const request = new Request('http://host.test/');

describe('a page whose secondary reads fail', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('serves the organization without its news', async () => {
    apiFailingOn('/news', { '/overview': { sites: [], cities: [], site_count: 0 } });

    const page = await orgLoader({
      request,
      context: { get: () => ({ organization: org }) },
    } as never);

    expect(page.news).toEqual([]);
  });

  it('serves the home page without its suggestions', async () => {
    apiFailingOn('sort=popular', { '/orgs': { items: [org, { ...org, slug: 'autre' }] } });

    const page = await homeLoader({ request } as never);

    expect(page.popular).toEqual([]);
    expect(page.organizations).toHaveLength(2);
  });
});
