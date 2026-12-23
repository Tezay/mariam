import { Link } from 'react-router';
import { Gauge, MapPin, UtensilsCrossed } from 'lucide-react';
import type { SiteResult } from '@/lib/api/sites';
import { FORMULAS } from '@/lib/site-profile';
import { cn } from '@/lib/utils';
import { TONE_CLASSES } from '../site/site-status';
import { FavoriteButton } from '../favorites/FavoriteButton';
import { distanceLabel, locality, resultStatus, siteKey } from './result-view';

export function StatusLine({ site }: { site: SiteResult }) {
  const status = resultStatus(site);
  return (
    <span
      className={cn(
        'flex items-start gap-1.5 text-[0.8125rem] font-semibold',
        TONE_CLASSES[status.tone].text
      )}
    >
      {site.status === 'capacity_reached' ? (
        <Gauge aria-hidden className="mt-px h-4 w-4 shrink-0" />
      ) : (
        <span
          aria-hidden
          className={cn('mt-[5px] h-2 w-2 shrink-0 rounded-full', TONE_CLASSES[status.tone].dot)}
        />
      )}
      {status.label}
    </span>
  );
}

interface SiteResultCardProps {
  site: SiteResult;
  href: string;
  /** Off on an organization's page, where every site is its own. */
  showOrg: boolean;
  /** Picked on the map. */
  active?: boolean;
}

export function SiteResultCard({ site, href, showOrg, active = false }: SiteResultCardProps) {
  const place = locality(site);
  const formulas = FORMULAS.filter((formula) => site.formulas.includes(formula.id));

  return (
    <div className="relative">
      <Link
        to={href}
        className={cn(
          'flex gap-3.5 rounded-[20px] border bg-site-surface p-4 pr-14 transition-colors hover:border-site-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand lg:gap-4',
          active ? 'border-site-brand ring-1 ring-site-brand' : 'border-site-line'
        )}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-site-brand-soft">
          {site.logo_url ? (
            <img src={site.logo_url} alt="" className="h-full w-full bg-white object-contain p-1" />
          ) : (
            <UtensilsCrossed aria-hidden className="h-6 w-6 text-site-brand" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          {showOrg && (
            <span className="text-[0.6875rem] font-semibold text-site-subtle">{site.org.name}</span>
          )}
          <span className="text-[0.9375rem] font-bold leading-snug lg:text-base">{site.name}</span>
          <StatusLine site={site} />
          {(place || site.distance_m != null) && (
            <span className="flex items-center gap-1.5 text-[0.8125rem] text-site-subtle">
              <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
              {[place, site.distance_m != null && distanceLabel(site.distance_m)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
          {formulas.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1.5">
              {formulas.map(({ id, label, icon: Icon }) => (
                <span
                  key={id}
                  className="flex items-center gap-1 rounded-lg bg-site-raised px-2 py-1 text-xs font-semibold"
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  {label}
                </span>
              ))}
            </span>
          )}
          {site.menu_today.length > 0 && (
            <span className="mt-1 text-[0.8125rem] text-site-subtle">
              <span className="font-semibold text-site-text">Au menu&nbsp;: </span>
              {site.menu_today.join(', ')}
            </span>
          )}
        </span>
      </Link>
      <FavoriteButton
        siteKey={siteKey(site)}
        name={site.name}
        className="absolute right-1.5 top-1.5"
      />
    </div>
  );
}
