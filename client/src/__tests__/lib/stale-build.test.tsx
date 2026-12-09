import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/runtime-config', () => ({ SUPPORT_EMAIL: 'support@example.org' }));

const reload = vi.fn();
const deleteCache = vi.fn(async () => true);
const original = window.location;

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });
  vi.stubGlobal('caches', { keys: async () => ['workbox-precache-v2'], delete: deleteCache });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: original });
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const staleModule = new TypeError('error loading dynamically imported module: /assets/Page.js');

describe('a module that failed to load', () => {
  it.each([
    'Failed to fetch dynamically imported module: /assets/Page.js',
    'Importing a module script failed.',
    "The requested module './rolldown-runtime.js' doesn't provide an export named: 'a'",
  ])('is recognised: %s', async (message) => {
    const { isModuleLoadError } = await import('@/lib/stale-build');

    expect(isModuleLoadError(new TypeError(message))).toBe(true);
  });

  it('shows the loader while the page reloads with the caches emptied', async () => {
    const { AppErrorFallback } = await import('@/components/ErrorBoundary');

    render(<AppErrorFallback error={staleModule} />);

    expect(screen.queryByText('Une erreur est survenue')).toBeNull();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(deleteCache).toHaveBeenCalledWith('workbox-precache-v2');
  });

  it('shows the error when a reload already failed to mend it', async () => {
    sessionStorage.setItem('mariam-build-recovery', String(Date.now()));
    const { AppErrorFallback } = await import('@/components/ErrorBoundary');

    render(<AppErrorFallback error={staleModule} />);

    expect(screen.getByText('Une erreur est survenue')).toBeDefined();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('any other error', () => {
  it('shows the error at once, with a way to the support', async () => {
    const { AppErrorFallback } = await import('@/components/ErrorBoundary');

    render(<AppErrorFallback error={new Error('boom')} />);

    expect(screen.getByText('Une erreur est survenue')).toBeDefined();
    expect(screen.getByRole('link', { name: /Écrire au support/ }).getAttribute('href')).toMatch(
      /^mailto:support@example\.org\?/
    );
    expect(reload).not.toHaveBeenCalled();
  });
});
