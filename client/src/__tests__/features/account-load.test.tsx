import { AxiosError, type AxiosResponse } from 'axios';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { userApi, type Account } from '@/lib/api/user';
import { stubCookies, stubLocalStorage } from '../session-fixtures';

const account = { email: 'eliot@example.org' } as Account;

function answered(status: number) {
  return new AxiosError('refused', undefined, undefined, undefined, { status } as AxiosResponse);
}

async function load() {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result;
}

describe('reading the account of a session', () => {
  beforeEach(() => {
    stubLocalStorage();
    stubCookies('__Host-csrf=value');
  });
  afterEach(() => {
    stubCookies('');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tells a failure from a sign-out, and reads the account again on demand', async () => {
    const failure = answered(502);
    vi.spyOn(userApi, 'get').mockRejectedValueOnce(failure).mockResolvedValueOnce(account);

    const result = await load();
    expect(result.current.loadError).toBe(failure);

    await act(() => result.current.retryLoad());
    expect(result.current.user).toBe(account);
    expect(result.current.loadError).toBeNull();
  });

  it('takes a refused session for a sign-out', async () => {
    vi.spyOn(userApi, 'get').mockRejectedValue(answered(401));

    const result = await load();
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.loadError).toBeNull();
  });

  it('leaves no failure behind once someone signs in', async () => {
    vi.spyOn(userApi, 'get').mockRejectedValue(answered(502));

    const result = await load();
    act(() => result.current.signIn(account));
    expect(result.current.loadError).toBeNull();
  });
});
