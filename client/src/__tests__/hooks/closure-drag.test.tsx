import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SiteProvider } from '@/contexts/SiteContext';
import type { Closure } from '@/lib/api/closures';

const update = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/lib/api/closures', () => ({ closuresApi: { update } }));

const { useClosureDrag } = await import('@/pages/admin/calendar/closure/useClosureDrag');

const holiday = {
  id: 1,
  start_date: '2026-12-25',
  end_date: '2026-12-25',
  reason: 'Noël',
  description: null,
} as Closure;
const data = {
  '2026-12-25': { date: '2026-12-25', menu: null, events: [], closure: holiday },
};
const calls = { onDay: vi.fn(), onClosure: vi.fn(), onRange: vi.fn(), onReload: vi.fn() };

const wrapper = ({ children }: { children: ReactNode }) => (
  <SiteProvider site={{ org: 'crous', site: 'nord' }}>{children}</SiteProvider>
);

function drag(from: string, to = from) {
  const { result } = renderHook(() => useClosureDrag({ data, canEdit: true, ...calls }), {
    wrapper,
  });
  act(() => result.current.press(from));
  act(() => result.current.hover(to));
  fireEvent.mouseUp(window);
}

beforeEach(() => vi.clearAllMocks());

describe('the gestures on the days of the calendar', () => {
  it('opens a closure of a single day on a click', () => {
    drag('2026-12-25');
    expect(calls.onClosure).toHaveBeenCalledWith(holiday);
  });

  it('opens a day without closure on a click', () => {
    drag('2026-12-24');
    expect(calls.onDay).toHaveBeenCalledWith('2026-12-24');
  });

  it('puts a range in order, whichever way it was drawn', () => {
    drag('2026-12-24', '2026-12-21');
    expect(calls.onRange).toHaveBeenCalledWith('2026-12-21', '2026-12-24');
  });

  it('stretches a closure from its edge', async () => {
    drag('2026-12-25', '2026-12-28');
    expect(update).toHaveBeenCalledWith({ org: 'crous', site: 'nord' }, 1, {
      start_date: '2026-12-25',
      end_date: '2026-12-28',
    });
    await waitFor(() => expect(calls.onReload).toHaveBeenCalled());
  });
});
