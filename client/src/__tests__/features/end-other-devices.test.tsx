import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { StepUpAnswer } from '@/hooks/useStepUp';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { mfa_enabled: true, passkeys_count: 1 },
    refreshUser: vi.fn(async () => {}),
  }),
}));
const confirmIdentity = vi.fn<() => Promise<StepUpAnswer>>();
vi.mock('@/hooks/useStepUp', () => ({ useStepUp: () => confirmIdentity }));
const deleteTotp = vi.fn<() => Promise<void>>();
const endOtherSessions = vi.fn<() => Promise<void>>();
vi.mock('@/lib/api/user', () => ({ userApi: { deleteTotp, endOtherSessions } }));

const { TotpManager } = await import('@/components/TotpManager');

beforeEach(() => {
  vi.clearAllMocks();
  deleteTotp.mockResolvedValue();
  endOtherSessions.mockResolvedValue();
});

describe('removing the authenticator app', () => {
  it('signs the other devices out once the box is ticked', async () => {
    confirmIdentity.mockResolvedValue({ endOthers: true });
    render(<TotpManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Désactiver' }));

    await vi.waitFor(() => expect(endOtherSessions).toHaveBeenCalled());
    expect(confirmIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ offerToEndOthers: true })
    );
    expect(deleteTotp).toHaveBeenCalled();
  });

  it('leaves them signed in otherwise', async () => {
    confirmIdentity.mockResolvedValue({ endOthers: false });
    render(<TotpManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Désactiver' }));

    await vi.waitFor(() => expect(deleteTotp).toHaveBeenCalled());
    expect(endOtherSessions).not.toHaveBeenCalled();
  });
});
