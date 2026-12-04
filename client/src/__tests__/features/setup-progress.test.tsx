import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SiteTodo } from '@/lib/api/sites';
import { signalWrite } from '@/lib/api/session';

const success = vi.fn();
vi.mock('@/lib/toast', () => ({ notify: { success } }));
const todo = vi.fn<() => Promise<SiteTodo>>();
vi.mock('@/lib/api/sites', () => ({ sitesApi: { todo } }));

const { useSetupSteps, useSiteTodo, useTodoRefresh } = await import('@/features/setup/useSiteTodo');

const SITE = { org: 'crous', site: 'nord' };

function todoWith(done: string[]): SiteTodo {
  return {
    menus_due: [],
    next_service: null,
    setup: (['service_hours', 'categories', 'push'] as const).map((key) => ({
      key,
      done: done.includes(key),
      admin: key !== 'push',
    })),
  };
}

beforeEach(() => {
  success.mockReset();
  todo.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the setup steps', () => {
  it('praise each step taken, not those already taken', () => {
    const { rerender } = renderHook(({ value }) => useSetupSteps(value, SITE, 'admin'), {
      initialProps: { value: todoWith(['service_hours']) },
    });
    expect(success).not.toHaveBeenCalled();

    rerender({ value: todoWith(['service_hours', 'categories']) });

    expect(success).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledWith('Étape franchie : Catégories du menu');
  });

  it('tell once the last step is taken', () => {
    const { rerender } = renderHook(({ value }) => useSetupSteps(value, SITE, 'admin'), {
      initialProps: { value: todoWith(['service_hours', 'categories']) },
    });

    rerender({ value: todoWith(['service_hours', 'categories', 'push']) });

    expect(success).toHaveBeenCalledTimes(1);
    expect(success.mock.calls[0][0]).toBe('Votre restaurant est prêt');
  });

  it('are read again after a burst of writes, once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    todo.mockResolvedValue(todoWith([]));
    const client = new QueryClient();
    renderHook(
      () => {
        useTodoRefresh();
        return useSiteTodo(SITE);
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }
    );
    await waitFor(() => expect(todo).toHaveBeenCalledTimes(1));

    act(() => {
      signalWrite();
      signalWrite();
      signalWrite();
    });
    await act(() => vi.advanceTimersByTimeAsync(500));

    await waitFor(() => expect(todo).toHaveBeenCalledTimes(2));
  });
});
