import { describe, it, expect } from 'vitest';
import { stepsFor, TOUR_FLAGS } from '@/features/tour/steps';

const targets = (tour: Parameters<typeof stepsFor>[0], mobile: boolean, withGuide = false) =>
  stepsFor(tour, { mobile, withGuide }).map((step) => String(step.target));

describe('stepsFor', () => {
  it('aims at the sidebar on a wide screen', () => {
    const wide = targets('orientation', false, true);
    expect(wide.every((target) => !target.includes('mobile'))).toBe(true);
    expect(wide).toContain('[data-tour="nav"]');
    expect(wide).toContain('[data-tour="setup"]');
  });

  it('aims at the bottom bar and the top bar on a phone, which has no search', () => {
    const phone = targets('orientation', true, true);
    expect(phone).toContain('[data-tour="nav-mobile"]');
    expect(phone).toContain('[data-tour="setup-mobile"]');
    expect(phone).not.toContain('[data-tour="search"]');
  });

  it('shows the setup guide only while it has steps', () => {
    expect(targets('orientation', false)).not.toContain('[data-tour="setup"]');
    expect(stepsFor('orientation', { mobile: false, withGuide: false })).toHaveLength(4);
  });

  it('gives the same steps to both layouts of the statistics tour', () => {
    expect(targets('stats', true)).toEqual(targets('stats', false));
  });

  it('centres the publish step on a phone, which opens the day view', () => {
    const publish = stepsFor('orientation', { mobile: true, withGuide: false }).find(
      (step) => step.title === 'Publier'
    );
    expect(publish?.target).toBe('body');
    expect(publish?.placement).toBe('center');
  });

  it('resolves the publish toggle itself on a wide screen', () => {
    const publish = stepsFor('orientation', { mobile: false, withGuide: false }).find(
      (step) => step.title === 'Publier'
    );
    expect(typeof publish?.target).toBe('function');
    expect(publish?.placement).not.toBe('center');
  });

  it('keeps the catalogue tour to the toolbar and one dish', () => {
    expect(stepsFor('catalog', { mobile: false, withGuide: false })).toHaveLength(2);
  });

  it('records each tour under its own flag', () => {
    expect(new Set(Object.values(TOUR_FLAGS)).size).toBe(3);
  });
});
