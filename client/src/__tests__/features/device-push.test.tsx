import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Account, PushDevice } from '@/lib/api/user';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { sites: [{}], organizations: [] } as unknown as Account }),
}));
const listPushDevices = vi.fn<() => Promise<PushDevice[]>>();
vi.mock('@/lib/api/user', () => ({ userApi: { listPushDevices } }));
const thisDeviceId = vi.fn<() => Promise<string | null>>();
vi.mock('@/lib/account-push', () => ({
  thisDeviceId,
  enableThisDevice: vi.fn(),
  disableThisDevice: vi.fn(),
}));
const platform = vi.hoisted(() => ({ value: 'desktop', installed: false }));
vi.mock('@/lib/app-install', () => ({
  detectPlatform: () => platform.value,
  isPwaInstalled: () => platform.installed,
}));
vi.mock('@/lib/push', () => ({ isPushSupported: () => true }));

const { DevicePush } = await import('@/features/notifications/DevicePush');

const LAPTOP: PushDevice = {
  id: 'laptop',
  device_name: 'Chrome sur macOS',
  created_at: '2026-12-02T09:00:00Z',
};

function renderCard() {
  render(
    <MemoryRouter>
      <DevicePush onDevicesChange={() => {}} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.stubGlobal('Notification', { permission: 'default' });
  platform.value = 'desktop';
  platform.installed = false;
  listPushDevices.mockResolvedValue([LAPTOP]);
  thisDeviceId.mockResolvedValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('notifications on this device', () => {
  it('offers to turn them on, without installing, on a computer', async () => {
    renderCard();

    expect(
      await screen.findByRole('button', { name: 'Recevoir les notifications sur cet appareil' })
    ).toBeDefined();
    expect(screen.getByText('Chrome sur macOS')).toBeDefined();
    expect(screen.queryByText('Cet appareil')).toBeNull();
  });

  it('says when this browser already receives them', async () => {
    thisDeviceId.mockResolvedValue('laptop');

    renderCard();

    expect(await screen.findByRole('button', { name: 'Désactiver' })).toBeDefined();
    expect(screen.getByText('Cet appareil')).toBeDefined();
  });

  it('asks an iPhone to install the app first', async () => {
    platform.value = 'ios';

    renderCard();

    expect(await screen.findByRole('link', { name: 'Installer Mariam' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Recevoir/ })).toBeNull();
  });

  it('explains notifications the browser blocks', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' });

    renderCard();

    expect(await screen.findByText(/sont bloquées pour Mariam/)).toBeDefined();
  });
});
