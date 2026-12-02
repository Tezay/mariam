import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { stubLocalStorage } from '../session-fixtures';

const thisDeviceId = vi.fn<() => Promise<string | null>>();
const enableThisDevice = vi.fn<() => Promise<string>>();
vi.mock('@/lib/account-push', () => ({ thisDeviceId, enableThisDevice }));
const platform = vi.hoisted(() => ({ value: 'android', installed: false }));
vi.mock('@/lib/app-install', () => ({
  detectPlatform: () => platform.value,
  isPwaInstalled: () => platform.installed,
}));
vi.mock('@/lib/push', () => ({ isPushSupported: () => true }));
vi.mock('@/lib/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const { PushOffer } = await import('@/features/notifications/PushOffer');

beforeEach(() => {
  stubLocalStorage();
  vi.stubGlobal('Notification', { permission: 'default' });
  platform.value = 'android';
  thisDeviceId.mockResolvedValue(null);
  enableThisDevice.mockReset().mockResolvedValue('phone');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the offer of notifications', () => {
  it('comes up on a browser that does not receive them yet', async () => {
    render(<PushOffer />);

    await userEvent.click(await screen.findByRole('button', { name: 'Activer' }));

    expect(enableThisDevice).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('stays away from a browser that already receives them', async () => {
    thisDeviceId.mockResolvedValue('phone');

    render(<PushOffer />);

    await waitFor(() => expect(thisDeviceId).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('waits a month once put off', async () => {
    const { unmount } = render(<PushOffer />);
    await userEvent.click(await screen.findByRole('button', { name: 'Plus tard' }));
    unmount();

    render(<PushOffer />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('is not made where notifications cannot arrive', async () => {
    platform.value = 'ios';

    render(<PushOffer />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole('status')).toBeNull();
    expect(thisDeviceId).not.toHaveBeenCalled();
  });
});
