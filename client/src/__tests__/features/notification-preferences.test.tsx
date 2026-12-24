import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  DigestPreferences,
  PushPreferences,
} from '@/features/notifications/NotificationPreferences';
import type { NotifPreferences } from '@/lib/api/user';

const PREFS: NotifPreferences = {
  notify_menu_unpublished: true,
  notify_menu_during_service: true,
  notify_menu_tomorrow: true,
  notify_traffic_drop: true,
  notify_low_satisfaction: true,
  notify_vote_anomaly: true,
  notify_site_inactive: true,
  notify_holiday_approaching: true,
  holiday_alert_days_before: 5,
  weekly_digest: false,
  digest_day: 0,
  digest_hour: 8,
};

function switchesFor(...scopes: ('site' | 'org')[]): (string | null)[] {
  render(
    <PushPreferences prefs={PREFS} scopes={scopes} onChange={() => {}} saveState={null} pushOn />
  );
  return screen.getAllByRole('switch').map((toggle) => toggle.getAttribute('aria-label'));
}

describe('alert switches', () => {
  it('offers a site team the rules it can act on', () => {
    expect(switchesFor('site')).toEqual([
      'Menu du jour non publié',
      'Alerte urgente pendant le service',
      'Menu de demain non préparé',
      'Chute de fréquentation',
      'Satisfaction en baisse',
      'Votes suspects',
      'Un jour férié approche',
    ]);
  });

  it('offers an account that is both every rule of either', () => {
    const switches = switchesFor('site', 'org');

    expect(switches).toContain('Menu du jour non publié');
    expect(switches).toContain('Site sans activité');
  });

  it('offers a supervisor the rules that reach it', () => {
    expect(switchesFor('org')).toEqual([
      'Alerte urgente pendant le service',
      'Chute de fréquentation',
      'Satisfaction en baisse',
      'Votes suspects',
      'Site sans activité',
    ]);
  });

  it('waits for a device before any switch can be turned on', () => {
    render(
      <PushPreferences
        prefs={PREFS}
        scopes={['site']}
        onChange={() => {}}
        saveState={null}
        pushOn={false}
      />
    );

    const switches = screen.getAllByRole('switch');
    expect(switches.every((toggle) => toggle.hasAttribute('disabled'))).toBe(true);
    expect(switches.every((toggle) => toggle.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(screen.getByLabelText('Jours avant le jour férié').hasAttribute('disabled')).toBe(false);
  });

  it('keeps the weekly email apart, whatever the devices', () => {
    render(<DigestPreferences prefs={PREFS} onChange={() => {}} saveState={null} />);

    expect(screen.getByRole('switch', { name: 'Résumé hebdomadaire par email' })).toBeDefined();
  });

  it('saves the days before a holiday once they are typed', async () => {
    const onChange = vi.fn();
    render(
      <PushPreferences
        prefs={PREFS}
        scopes={['site']}
        onChange={onChange}
        saveState={null}
        pushOn
      />
    );
    const field = screen.getByLabelText<HTMLInputElement>('Jours avant le jour férié');

    await userEvent.clear(field);
    await userEvent.type(field, '12');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.tab();

    expect(onChange.mock.calls).toEqual([[{ holiday_alert_days_before: 12 }]]);
  });
});
