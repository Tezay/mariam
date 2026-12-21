import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { StepUpAnswer } from '@/hooks/useStepUp';
import type { ConnectedDevice } from '@/lib/api/user';

const logout = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ logout }) }));
const confirmIdentity = vi.fn<() => Promise<StepUpAnswer>>();
vi.mock('@/hooks/useStepUp', () => ({ useStepUp: () => confirmIdentity }));
const listSessions = vi.fn<() => Promise<ConnectedDevice[]>>();
const endSession = vi.fn<(id: string) => Promise<void>>();
const endOtherSessions = vi.fn<() => Promise<void>>();
vi.mock('@/lib/api/user', () => ({ userApi: { listSessions, endSession, endOtherSessions } }));

const { ConnectedDevices } = await import('@/features/security/ConnectedDevices');

function device(id: string, current = false): ConnectedDevice {
  return {
    id,
    device_label: `${id} · Safari`,
    method: 'passkey',
    persistent: true,
    created_at: '2026-12-02T09:00:00Z',
    last_used_at: '2026-12-20T09:00:00Z',
    current,
  };
}

function row(name: string) {
  return within(screen.getByText(name).closest('li')!);
}

beforeEach(() => {
  vi.clearAllMocks();
  listSessions.mockResolvedValue([device('Mac', true), device('iPhone'), device('iPad')]);
  endSession.mockResolvedValue();
  endOtherSessions.mockResolvedValue();
});

describe('connected devices', () => {
  it('signs another device out once the identity is confirmed', async () => {
    confirmIdentity.mockResolvedValue({ endOthers: false });
    render(<ConnectedDevices />);
    await screen.findByText('iPhone · Safari');

    fireEvent.click(row('iPhone · Safari').getByRole('button', { name: 'Déconnecter' }));

    await vi.waitFor(() => expect(endSession).toHaveBeenCalledWith('iPhone'));
    expect(confirmIdentity).toHaveBeenCalledWith(expect.objectContaining({ tone: 'destructive' }));
    await vi.waitFor(() => expect(screen.queryByText('iPhone · Safari')).toBeNull());
  });

  it('leaves it signed in when the confirmation is declined', async () => {
    confirmIdentity.mockResolvedValue(false);
    render(<ConnectedDevices />);
    await screen.findByText('iPhone · Safari');

    fireEvent.click(row('iPhone · Safari').getByRole('button', { name: 'Déconnecter' }));

    await vi.waitFor(() => expect(confirmIdentity).toHaveBeenCalled());
    expect(endSession).not.toHaveBeenCalled();
  });

  it('signs this device out like the account menu does', async () => {
    render(<ConnectedDevices />);
    await screen.findByText('Cet appareil');

    fireEvent.click(row('Mac · Safari').getByRole('button', { name: 'Se déconnecter' }));

    expect(logout).toHaveBeenCalled();
    expect(confirmIdentity).not.toHaveBeenCalled();
  });

  it('signs every other device out at once', async () => {
    confirmIdentity.mockResolvedValue({ endOthers: false });
    render(<ConnectedDevices />);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Déconnecter les autres appareils' })
    );

    await vi.waitFor(() => expect(endOtherSessions).toHaveBeenCalled());
    await vi.waitFor(() => expect(screen.queryByText('iPad · Safari')).toBeNull());
    expect(screen.getByText('Mac · Safari')).toBeDefined();
  });
});
