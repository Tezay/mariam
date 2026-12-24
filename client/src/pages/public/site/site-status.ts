import type { Closure } from '@/lib/api/closures';
import { parisToday } from '@/lib/date-utils';
import { getServiceStatus } from '@/lib/service-utils';
import type { Site } from '@/lib/api/sites';
import { isServed } from './days';

export interface SiteStatus {
  label: string;
  tone: 'ok' | 'soon' | 'subtle' | 'danger';
  full: boolean;
}

export const TONE_CLASSES = {
  ok: { text: 'text-site-ok', dot: 'bg-site-ok', pill: 'bg-site-ok-soft' },
  soon: { text: 'text-site-soon', dot: 'bg-site-soon', pill: 'bg-site-note' },
  subtle: { text: 'text-site-subtle', dot: 'bg-site-subtle', pill: 'bg-site-raised' },
  danger: { text: 'text-site-danger', dot: 'bg-site-danger', pill: 'bg-site-danger-soft' },
};

const STATUS_TONES = { green: 'ok', amber: 'soon', gray: 'subtle' } as const;

export function siteStatus(
  site: Site,
  closure: Closure | null,
  now: Date,
  capacityReached: boolean,
  menuToday: boolean
): SiteStatus | null {
  if (closure) {
    return {
      label: `Fermé · ${closure.reason ?? 'fermeture exceptionnelle'}`,
      tone: 'danger',
      full: false,
    };
  }
  if (site.service_days.length === 0) return null;
  // An exceptional opening, whose hours nobody gives.
  if (menuToday && !isServed(parisToday(now), site.service_days)) return null;
  const status = getServiceStatus(site.service_hours, site.service_days, now);
  if (status.isOpen && capacityReached) {
    return { label: 'Ouvert · capacité atteinte', tone: 'danger', full: true };
  }
  return { label: status.label, tone: STATUS_TONES[status.color], full: false };
}
