import type {
  Formula,
  PaymentMethod,
  ServiceHours,
  Site,
  SitePatch,
  VoteIconPreset,
} from '@/lib/api/sites';
import { parseSiteName, SITE_NAME_RULE } from '@/lib/site-name';
import { PAYMENT_OPTIONS, type Service, type SiteLink } from '@/lib/site-profile';

/** What the save bar writes of a site; its images are stored as soon as they are sent. */
export interface SiteForm {
  name: string;
  formulas: Formula[];
  addressLabel: string;
  addressLat: number | null;
  addressLon: number | null;
  addressCity: string | null;
  addressPostcode: string | null;
  email: string;
  phone: string;
  wheelchairAccess: boolean | null;
  paymentMethods: PaymentMethod[];
  serviceDays: number[];
  /** Those of a day not served stay here, for when it is ticked again; none is sent. */
  serviceHours: ServiceHours;
  serviceCapacity: string;
  menuReminderHour: number;
  tagline: string;
  description: string;
  accessInfo: string;
  qualityCommitments: string;
  services: Service[];
  links: SiteLink[];
  menuDaysAhead: number;
  menuDaysBack: number;
  tagIds: string[];
  certificationIds: string[];
  voteEnabled: boolean;
  voteIconPreset: VoteIconPreset;
  voteCategoryIds: number[];
  showCrowdFavourites: boolean;
}

export function formOf(site: Site): SiteForm {
  return {
    name: site.name,
    formulas: site.formulas,
    addressLabel: site.address_label ?? '',
    addressLat: site.address_lat,
    addressLon: site.address_lon,
    addressCity: site.address_city,
    addressPostcode: site.address_postcode,
    email: site.email ?? '',
    phone: site.phone ?? '',
    wheelchairAccess: site.wheelchair_access,
    paymentMethods: site.payment_methods ?? [],
    serviceDays: site.service_days,
    serviceHours: site.service_hours,
    serviceCapacity: site.service_capacity != null ? String(site.service_capacity) : '',
    menuReminderHour: site.menu_reminder_hour ?? 15,
    tagline: site.tagline ?? '',
    description: site.description ?? '',
    accessInfo: site.access_info ?? '',
    qualityCommitments: site.quality_commitments ?? '',
    services: site.services,
    links: site.links,
    menuDaysAhead: site.menu_days_ahead ?? 7,
    menuDaysBack: site.menu_days_back ?? 30,
    tagIds: site.dietary_tags.map((tag) => tag.id),
    certificationIds: site.certifications.map((cert) => cert.id),
    voteEnabled: site.vote_enabled,
    voteIconPreset: site.vote_icon_preset,
    voteCategoryIds: site.vote_category_ids ?? [],
    showCrowdFavourites: site.show_crowd_favourites ?? false,
  };
}

function linkInput(link: SiteLink): SiteLink {
  return {
    kind: link.kind,
    url: link.url.trim(),
    label: link.kind === 'website' ? (link.label ?? '') : null,
  };
}

// The choices whose order means nothing are sorted: ticking back what was
// unticked leaves nothing to save.
function inputOf(form: SiteForm): SitePatch {
  return {
    name: form.name,
    formulas: [...form.formulas].sort(),
    address_label: form.addressLabel || null,
    address_lat: form.addressLat,
    address_lon: form.addressLon,
    address_city: form.addressCity,
    address_postcode: form.addressPostcode,
    email: form.email || null,
    phone: form.phone || null,
    wheelchair_access: form.wheelchairAccess,
    payment_methods: PAYMENT_OPTIONS.map((option) => option.id).filter((id) =>
      form.paymentMethods.includes(id)
    ),
    service_days: [...form.serviceDays].sort(),
    service_hours: Object.fromEntries(
      Object.entries(form.serviceHours).filter(([day]) => form.serviceDays.includes(Number(day)))
    ),
    service_capacity: form.serviceCapacity ? Number(form.serviceCapacity) : null,
    menu_reminder_hour: form.menuReminderHour,
    tagline: form.tagline,
    description: form.description,
    access_info: form.accessInfo,
    quality_commitments: form.qualityCommitments,
    services: [...form.services].sort(),
    links: form.links.map(linkInput),
    menu_days_ahead: form.menuDaysAhead,
    menu_days_back: form.menuDaysBack,
    tag_ids: [...form.tagIds].sort(),
    certification_ids: [...form.certificationIds].sort(),
    vote_enabled: form.voteEnabled,
    vote_icon_preset: form.voteIconPreset,
    vote_category_ids: [...form.voteCategoryIds].sort((a, b) => a - b),
    show_crowd_favourites: form.showCrowdFavourites,
  };
}

/** The keys of `next` whose value differs from the one in `previous`. */
export function changesOf<T extends object>(next: T, previous: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(previous[key as keyof T])
    )
  ) as Partial<T>;
}

export function patchOf(form: SiteForm, saved: SiteForm): SitePatch {
  return changesOf(inputOf(form), inputOf(saved));
}

export type CheckedField = 'name' | 'email' | 'phone';

export const FIELD_RULES: Record<CheckedField, (value: string) => string | null> = {
  name: (value) => (parseSiteName(value) === null ? SITE_NAME_RULE : null),
  email: (value) =>
    !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : 'Adresse e-mail invalide',
  phone: (value) => {
    if (!value) return null;
    const digits = value.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return 'Numéro invalide (7 à 15 chiffres)';
    return /^\+?[\d\s\-().]+$/.test(value) ? null : 'Format invalide';
  },
};

const DEFAULT_HOURS = { open: '11:30', close: '14:00' };

/** The hours most days follow: the first ones entered, or usual lunch hours. */
export function usualHours(form: Pick<SiteForm, 'serviceDays' | 'serviceHours'>) {
  const day = [...form.serviceDays].sort().find((d) => form.serviceHours[String(d)]);
  if (day !== undefined) return form.serviceHours[String(day)];
  return Object.values(form.serviceHours)[0] ?? DEFAULT_HOURS;
}

export function sameHours(days: number[], hours: ServiceHours[string]): ServiceHours {
  return Object.fromEntries(days.map((day) => [String(day), hours]));
}
