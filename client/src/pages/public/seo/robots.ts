import { DASHBOARD_SEGMENTS } from '@/lib/dashboard-paths';

// The API stays open to crawlers, which fetch it to render the pages; its
// responses carry X-Robots-Tag: noindex.
// A bare `/org` would also close every organization whose slug starts with it.
const PRIVATE_PATHS = DASHBOARD_SEGMENTS.flatMap((segment) =>
  ['$', '/', '?'].map((end) => `/${segment}${end}`)
);

export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
    '',
    // Common Crawl feeds bulk scrapers.
    'User-agent: CCBot',
    'Disallow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
