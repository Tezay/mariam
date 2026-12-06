import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function freshFavorites() {
  vi.resetModules();
  return (await import('@/lib/favorites')).useFavorites;
}

afterEach(() => localStorage.clear());

describe('useFavorites', () => {
  it('adds a site first, removes it, and keeps them on the device', async () => {
    const useFavorites = await freshFavorites();
    const { result } = renderHook(() => useFavorites());

    act(() => result.current.toggle('crous/mail'));
    act(() => result.current.toggle('crous/nord'));
    expect(result.current.favorites).toEqual(['crous/nord', 'crous/mail']);

    act(() => result.current.toggle('crous/mail'));
    expect(result.current.favorites).toEqual(['crous/nord']);
    expect(JSON.parse(localStorage.getItem('mariam-favorites') ?? '')).toEqual(['crous/nord']);
  });

  it('ignores what it cannot read', async () => {
    localStorage.setItem('mariam-favorites', '{"not": "a list"}');
    const useFavorites = await freshFavorites();
    expect(renderHook(() => useFavorites()).result.current.favorites).toEqual([]);
  });

  it('follows the favourites changed in another tab', async () => {
    const useFavorites = await freshFavorites();
    const { result } = renderHook(() => useFavorites());

    localStorage.setItem('mariam-favorites', '["crous/mail"]');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'mariam-favorites' }));
    });
    expect(result.current.favorites).toEqual(['crous/mail']);
  });
});
