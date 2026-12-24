import { describe, it, expect } from 'vitest';
import type { Site } from '@/lib/api/sites';
import { changesOf, formOf, patchOf, type SiteForm } from '@/pages/admin/settings/site-form';

const LUNCH = { open: '11:30', close: '14:00' };

const SAVED: SiteForm = {
  ...formOf({
    name: 'Sciences',
    formulas: [],
    service_days: [0, 1],
    service_hours: { '0': LUNCH, '1': LUNCH },
    dietary_tags: [],
    certifications: [],
    services: ['wifi', 'terrace'],
    links: [{ kind: 'izly', url: 'https://mon-espace.izly.fr', label: null }],
  } as unknown as Site),
  addressLabel: '1 rue de la Paix, Paris',
  addressLat: 48.86,
  addressLon: 2.33,
};

describe('patchOf', () => {
  it('sends nothing when nothing changed', () => {
    expect(patchOf({ ...SAVED, services: ['terrace', 'wifi'] }, SAVED)).toEqual({});
  });

  it('sends the changed fields only, as the API names them', () => {
    const form = { ...SAVED, accessInfo: 'Métro 8.', menuDaysAhead: 0 };

    expect(patchOf(form, SAVED)).toEqual({ access_info: 'Métro 8.', menu_days_ahead: 0 });
  });

  it('sends every link once one changes, trimmed, with a label for a website only', () => {
    const form = {
      ...SAVED,
      links: [
        ...SAVED.links,
        { kind: 'website' as const, url: ' https://www.crous-demo.fr ', label: 'Site du Crous' },
      ],
    };

    expect(patchOf(form, SAVED).links).toEqual([
      { kind: 'izly', url: 'https://mon-espace.izly.fr', label: null },
      { kind: 'website', url: 'https://www.crous-demo.fr', label: 'Site du Crous' },
    ]);
  });
});

it('shows a payment method only once the site has set it', () => {
  expect(SAVED.paymentMethods).toEqual([]);
  expect(patchOf({ ...SAVED, paymentMethods: ['cb', 'izly'] }, SAVED)).toEqual({
    payment_methods: ['izly', 'cb'],
  });
});

describe('changesOf', () => {
  it('keeps what was typed while the form was being saved', () => {
    const typed = { ...SAVED, tagline: 'Nouvelle carte' };

    expect({ ...SAVED, ...changesOf(typed, SAVED) }.tagline).toBe('Nouvelle carte');
  });
});
