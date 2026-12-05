import { Link } from 'react-router';
import { CalendarX2, ChevronLeft, Gauge } from 'lucide-react';
import type { OrgOverview, PublicOrg } from '@/lib/api/sites';
import { longDate } from '@/lib/date-utils';
import { OrgQuality } from './OrgQuality';

// The nearest only: the site's page lists them all.
const CLOSURES_SHOWN = 3;
const PILL =
  'flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold backdrop-blur-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

function cityList(cities: string[]): string {
  if (cities.length < 2) return cities.join('');
  return `${cities.slice(0, -1).join(', ')} et ${cities[cities.length - 1]}`;
}

function closureDates(start: string, end: string): string {
  const day = (date: string) => longDate(date, { weekday: false });
  return start === end ? `le ${day(start)}` : `du ${day(start)} au ${day(end)}`;
}

export function OrgHero({
  org,
  overview,
  everywhere,
}: {
  org: PublicOrg;
  overview: OrgOverview;
  everywhere: boolean;
}) {
  const covers = overview.sites
    .flatMap((site) => (site.cover_url ? [site.cover_url] : []))
    .slice(0, 4);
  const count = overview.site_count;

  return (
    <header className="relative isolate overflow-hidden bg-site-brand-solid text-white">
      {covers.length > 0 && (
        <div aria-hidden className="absolute inset-0 -z-10 flex">
          {covers.map((cover) => (
            <img key={cover} src={cover} alt="" className="h-full min-w-0 flex-1 object-cover" />
          ))}
        </div>
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-t from-site-brand-solid via-site-brand-solid/85 to-site-brand-solid/60"
      />
      <div aria-hidden className="site-dots absolute inset-0 -z-10 text-white/10" />
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pb-6 pt-5 lg:px-6 lg:pb-8 lg:pt-6">
        {everywhere && (
          <Link
            to="/"
            className="flex w-fit items-center gap-1 text-sm font-semibold text-white/80 hover:text-white"
          >
            <ChevronLeft aria-hidden className="h-4 w-4" />
            Tous les restaurants
          </Link>
        )}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-end lg:gap-10">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5 pt-2 lg:pt-4">
              <h1 className="text-[2.25rem] font-extrabold leading-[1.05] tracking-tight lg:text-5xl">
                {org.name}
              </h1>
              <p className="text-base text-white/85 lg:text-xl">
                {count}&nbsp;{count === 1 ? 'restaurant' : 'restaurants'}
                {overview.cities.length > 0 && ` à ${cityList(overview.cities)}`}
              </p>
            </div>
            <ul className="flex flex-wrap gap-2">
              <li className={`${PILL} bg-white/15`}>
                <span
                  aria-hidden
                  className={`h-2 w-2 rounded-full ${overview.serving_count > 0 ? 'bg-site-ok' : 'bg-white/60'}`}
                />
                {overview.serving_count > 0
                  ? `${overview.serving_count}\u00a0${overview.serving_count === 1 ? 'ouvert' : 'ouverts'} en ce moment`
                  : 'Aucun restaurant ouvert en ce moment'}
              </li>
              {overview.capacity_reached.map((site) => (
                <li key={site.slug}>
                  <Link
                    to={`/${org.slug}/${site.slug}`}
                    className={`${PILL} bg-site-danger text-white`}
                  >
                    <Gauge aria-hidden className="h-4 w-4" />
                    {site.name}&nbsp;: capacité atteinte
                  </Link>
                </li>
              ))}
              {overview.closures.slice(0, CLOSURES_SHOWN).map((closure) => (
                <li key={`${closure.site.slug}-${closure.start_date}`}>
                  <Link
                    to={`/${org.slug}/${closure.site.slug}`}
                    className={`${PILL} bg-white/15 hover:bg-white/25`}
                  >
                    <CalendarX2 aria-hidden className="h-4 w-4" />
                    {closure.site.name} fermé {closureDates(closure.start_date, closure.end_date)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <OrgQuality menus={overview.quality.menus} variant="hero" className="max-lg:hidden" />
        </div>
      </div>
    </header>
  );
}
