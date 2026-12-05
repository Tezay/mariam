import type { SiteResult } from '@/lib/api/sites';
import { longDate } from '@/lib/date-utils';
import { formatTime } from '@/lib/service-utils';
import type { SiteStatus } from '../site/site-status';

export function resultStatus(site: SiteResult): Omit<SiteStatus, 'full'> {
  switch (site.status) {
    case 'open':
      return {
        label: `Ouvert · ${formatTime(site.opens_at ?? '')}–${formatTime(site.closes_at ?? '')}`,
        tone: 'ok',
      };
    case 'capacity_reached':
      return { label: 'Ouvert · capacité atteinte', tone: 'danger' };
    case 'opens_later':
      return { label: `Ouvre à ${formatTime(site.opens_at ?? '')}`, tone: 'soon' };
    case 'closed': {
      // Hours today mean today's service is over.
      const closed = site.opens_at ? 'Fermé' : "Fermé aujourd'hui";
      return {
        label: site.next_service
          ? `${closed} · Prochain service\u00a0: ${longDate(site.next_service)}`
          : closed,
        tone: 'subtle',
      };
    }
  }
}

const KILOMETRES = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

// The position is rounded to about a kilometre: nothing finer would be true.
export function distanceLabel(metres: number): string {
  return metres < 1000 ? 'à moins de 1\u00a0km' : `à ${KILOMETRES.format(metres / 1000)}\u00a0km`;
}

export function locality(site: SiteResult): string | null {
  return [site.address_postcode, site.address_city].filter(Boolean).join(' ') || null;
}

export const siteKey = (site: SiteResult) => `${site.org.slug}/${site.slug}`;
