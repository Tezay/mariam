import { Link } from 'react-router';
import { UtensilsCrossed } from 'lucide-react';
import type { SiteResult } from '@/lib/api/sites';
import { siteKey } from './result-view';
import { StatusLine } from './SiteResultCard';

export function SiteTile({ site, showOrg }: { site: SiteResult; showOrg: boolean }) {
  return (
    <Link
      to={`/${siteKey(site)}`}
      className="flex w-[264px] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] border border-site-line bg-site-surface transition-colors hover:border-site-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand lg:w-auto"
    >
      {site.cover_url ? (
        <img src={site.cover_url} alt="" loading="lazy" className="h-32 w-full object-cover" />
      ) : (
        <span className="site-dots flex h-32 items-center justify-center bg-site-brand-soft text-site-brand/25">
          {site.logo_url ? (
            <img
              src={site.logo_url}
              alt=""
              className="h-14 w-14 rounded-xl bg-white object-contain p-1.5"
            />
          ) : (
            <UtensilsCrossed aria-hidden className="h-8 w-8 text-site-brand" />
          )}
        </span>
      )}
      <span className="flex flex-1 flex-col gap-1 p-3.5">
        {showOrg && (
          <span className="text-[11px] font-semibold text-site-subtle">{site.org.name}</span>
        )}
        <span className="font-bold leading-snug">{site.name}</span>
        <StatusLine site={site} />
        {site.menu_today.length > 0 && (
          <span className="mt-1 line-clamp-2 text-[13px] text-site-subtle">
            <span className="font-semibold text-site-text">Au menu&nbsp;: </span>
            {site.menu_today.join(', ')}
          </span>
        )}
      </span>
    </Link>
  );
}
