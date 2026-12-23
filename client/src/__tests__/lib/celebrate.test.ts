import { expect, it, vi } from 'vitest';
import { burst } from '@/lib/celebrate';

const { create, fire } = vi.hoisted(() => {
  const fire = vi.fn();
  return { fire, create: vi.fn(() => fire) };
});
vi.mock('canvas-confetti', () => ({ default: { create } }));

it('draws without a worker, which the Content-Security-Policy refuses', async () => {
  burst(null, 'celebration');

  await vi.waitFor(() => expect(fire).toHaveBeenCalledOnce());
  expect(create).toHaveBeenCalledWith(undefined, expect.objectContaining({ useWorker: false }));
  expect(fire).toHaveBeenCalledWith(expect.objectContaining({ disableForReducedMotion: true }));
});
