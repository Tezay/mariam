import { useCallback, useEffect, useState } from 'react';

export interface DisplayPrefs {
  theme?: 'system' | 'light' | 'dark';
  contrast?: 'standard' | 'more';
  textSize?: 'small' | 'standard' | 'large' | 'larger';
  spacing?: 'standard' | 'airy';
  font?: 'default' | 'atkinson' | 'opendyslexic';
}

const KEY = 'mariam-display';

declare global {
  interface Window {
    /** Set by src/theme-init.js. */
    __mariamDisplay?: { read(): DisplayPrefs; apply(prefs: DisplayPrefs): void };
  }
}

export function useDisplayPrefs() {
  const [prefs, setPrefs] = useState<DisplayPrefs>({});

  useEffect(() => {
    setPrefs(window.__mariamDisplay?.read() ?? {});
  }, []);

  const save = useCallback((next: DisplayPrefs) => {
    setPrefs(next);
    try {
      if (Object.keys(next).length > 0) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      // Without storage the choice still applies to this page.
    }
    window.__mariamDisplay?.apply(next);
  }, []);

  return {
    prefs,
    change: (patch: DisplayPrefs) => save({ ...prefs, ...patch }),
    reset: (keys: (keyof DisplayPrefs)[]) =>
      save(
        Object.fromEntries(
          Object.entries(prefs).filter(([key]) => !keys.includes(key as keyof DisplayPrefs))
        )
      ),
  };
}
