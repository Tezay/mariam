import { Link } from 'react-router';
import { Bell, ChevronRight, Gauge, MapPin, Search } from 'lucide-react';
import type { Closure } from '@/lib/api/closures';
import type { PublicOrg } from '@/lib/api/sites';
import { cn } from '@/lib/utils';
import { FavoriteButton } from '../favorites/FavoriteButton';
import type { RestaurantPublic } from '../menu-types';
import { addressLines } from './address';
import { siteStatus, TONE_CLASSES, type SiteStatus } from './site-status';
import { DisplayButton } from '../display/DisplayButton';

function StatusMark({ status }: { status: SiteStatus }) {
  if (status.full) return <Gauge aria-hidden className="h-4 w-4 shrink-0" />;
  return <span aria-hidden className={cn('h-2 w-2 rounded-full', TONE_CLASSES[status.tone].dot)} />;
}

export function NotificationsButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-11 items-center justify-center gap-2 rounded-xl bg-site-brand-soft px-4 text-sm font-bold text-site-brand transition-opacity hover:opacity-90',
        className
      )}
    >
      <Bell aria-hidden className="h-4 w-4" />
      Recevoir le menu chaque jour
    </button>
  );
}

interface SiteHeaderProps {
  organization: PublicOrg;
  site: RestaurantPublic;
  closure: Closure | null;
  now: Date;
  capacityReached: boolean;
  onOpenNotifications: () => void;
  onOpenSearch: () => void;
}

export function SiteHeader({
  organization,
  site,
  closure,
  now,
  capacityReached,
  onOpenNotifications,
  onOpenSearch,
}: SiteHeaderProps) {
  const favorite = (
    <FavoriteButton siteKey={`${organization.slug}/${site.slug}`} name={site.name} />
  );
  const status = siteStatus(site, closure, now, capacityReached);
  const address = addressLines(site);
  const orgName = (
    <Link to={`/${organization.slug}`} className="hover:text-site-text">
      {organization.name}
    </Link>
  );

  return (
    <header className="border-b border-site-line bg-site-surface">
      <div className="mx-auto max-w-[1200px] lg:px-6">
        <nav
          aria-label="Fil d'Ariane"
          className="hidden flex-wrap items-center justify-between gap-3 py-3 lg:flex"
        >
          <p className="flex items-center gap-2 text-sm text-site-subtle">
            <span className="py-2.5 font-semibold">{orgName}</span>
            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
            <span className="font-semibold text-site-text">{site.name}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-11 items-center gap-2 rounded-xl border border-site-line px-4 text-sm font-semibold text-site-subtle transition-colors hover:border-site-brand hover:text-site-text"
            >
              <Search aria-hidden className="h-4 w-4" />
              Rechercher
            </button>
            <DisplayButton variant="icon" />
            {favorite}
            <NotificationsButton onClick={onOpenNotifications} />
          </div>
        </nav>

        <div className="flex items-center gap-3 py-3 pl-4 pr-2 lg:gap-8 lg:px-0 lg:pb-9 lg:pt-5">
          <div className="flex min-w-0 flex-1 flex-col lg:gap-4">
            <div className="flex min-w-0 items-center gap-3 lg:gap-4">
              {site.logo_url && (
                <img
                  src={site.logo_url}
                  alt=""
                  className="h-11 w-11 shrink-0 rounded-xl border border-site-line bg-white object-contain p-1 lg:h-[72px] lg:w-[72px] lg:rounded-[18px] lg:p-1.5"
                />
              )}
              <div className="flex min-w-0 flex-col gap-px">
                <h1 className="truncate text-[1.0625rem] font-bold leading-tight text-site-brand lg:whitespace-normal lg:text-[2.5rem] lg:leading-[1.1] lg:tracking-tight">
                  {site.name}
                </h1>
                <p className="order-first text-[0.6875rem] font-semibold text-site-subtle lg:order-none lg:mt-1.5 lg:text-[0.9375rem] lg:font-normal">
                  {orgName}
                </p>
                {status && (
                  <p
                    className={cn(
                      'flex items-center gap-1.5 text-[0.8125rem] font-semibold lg:hidden',
                      TONE_CLASSES[status.tone].text
                    )}
                  >
                    <StatusMark status={status} />
                    {status.label}
                  </p>
                )}
                {address && (
                  <p className="truncate text-xs text-site-subtle lg:hidden">
                    {address.street}
                    {site.address_city && `, ${site.address_city}`}
                  </p>
                )}
              </div>
            </div>

            {site.tagline && (
              <p className="hidden max-w-[34rem] text-lg font-medium lg:block">{site.tagline}</p>
            )}

            {(status || address) && (
              <div className="hidden flex-wrap items-center gap-3 lg:flex">
                {status && (
                  <span
                    className={cn(
                      'flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-bold',
                      TONE_CLASSES[status.tone].text,
                      TONE_CLASSES[status.tone].pill
                    )}
                  >
                    <StatusMark status={status} />
                    {status.label}
                  </span>
                )}
                {address && (
                  <span className="flex items-center gap-1.5 text-sm text-site-subtle">
                    <MapPin aria-hidden className="h-4 w-4" />
                    {[address.street, address.locality].filter(Boolean).join(', ')}
                  </span>
                )}
              </div>
            )}
          </div>

          {site.cover_url && (
            <img
              src={site.cover_url}
              alt=""
              className="hidden h-[280px] min-w-0 flex-1 rounded-3xl object-cover lg:block"
            />
          )}

          <div className="flex shrink-0 self-start lg:hidden">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Rechercher un restaurant ou un plat"
              className="flex h-11 w-11 items-center justify-center rounded-full text-site-subtle transition-colors hover:bg-site-raised"
            >
              <Search aria-hidden className="h-5 w-5" />
            </button>
            {favorite}
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Recevoir les notifications"
              className="flex h-11 w-11 items-center justify-center rounded-full text-site-subtle transition-colors hover:bg-site-raised"
            >
              <Bell aria-hidden className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
