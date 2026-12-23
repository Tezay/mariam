import { Link } from 'react-router';
import { UtensilsCrossed } from 'lucide-react';
import type { SiteResult } from '@/lib/api/sites';
import { FavoriteButton } from '../favorites/FavoriteButton';
import { siteKey } from './result-view';
import { StatusLine } from './SiteResultCard';

export function SiteTile({ site, showOrg }: { site: SiteResult; showOrg: boolean }) {
  return (
    <div className="relative w-[264px] shrink-0 snap-start lg:w-auto">
      <Link
        to={`/${siteKey(site)}`}
        className="flex h-full flex-col overflow-hidden rounded-[20px] border border-site-line bg-site-surface transition-colors hover:border-site-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand"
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
            <span className="text-[0.6875rem] font-semibold text-site-subtle">{site.org.name}</span>
          )}
          <span className="font-bold leading-snug">{site.name}</span>
          <StatusLine site={site} />
          {site.menu_today.length > 0 && (
            <span className="mt-1 line-clamp-2 text-[0.8125rem] text-site-subtle">
              <span className="font-semibold text-site-text">Au menu&nbsp;: </span>
              {site.menu_today.join(', ')}
            </span>
          )}
        </span>
      </Link>
      <FavoriteButton
        siteKey={siteKey(site)}
        name={site.name}
        className="absolute right-2 top-2 bg-site-surface/90 hover:bg-site-surface"
      />
    </div>
  );
}

export function SiteRow({
  title,
  sites,
  showOrg,
}: {
  title: string;
  sites: SiteResult[];
  showOrg: boolean;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold lg:text-2xl lg:tracking-tight">{title}</h2>
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0">
        {sites.map((site) => (
          <SiteTile key={siteKey(site)} site={site} showOrg={showOrg} />
        ))}
      </div>
    </section>
  );
}
