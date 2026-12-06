import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'mariam-favorites';
// The most `GET /v1/sites` reads in one call.
export const FAVORITES_MAX = 50;

const NONE: string[] = [];
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : NONE;
  } catch {
    return NONE;
  }
}

function snapshot(): string[] {
  cache ??= read();
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed them.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function write(next: string[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing may refuse it: the favourites last as long as the page.
  }
  for (const listener of listeners) listener();
}

/** The visitor's favourite sites, as `org/site`, kept on this device only. */
export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, snapshot, () => NONE);
  const toggle = useCallback((key: string) => {
    const current = snapshot();
    write(
      current.includes(key)
        ? current.filter((favorite) => favorite !== key)
        : [key, ...current].slice(0, FAVORITES_MAX)
    );
  }, []);
  return { favorites, toggle };
}
