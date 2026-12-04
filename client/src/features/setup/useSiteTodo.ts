import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SiteRef } from '@/lib/api/client';
import { onWrite } from '@/lib/api/session';
import { sitesApi, type SiteTodo } from '@/lib/api/sites';
import type { Role } from '@/lib/api/user';
import { notify } from '@/lib/toast';
import { SETUP } from './setup-steps';

const TODO_KEY = 'site-todo';

// A burst of writes, such as an import, asks once.
const AFTER_WRITES_MS = 400;

export type SetupStep = SiteTodo['setup'][number];

/** What is left to do on the site; none outside a site. */
export function useSiteTodo(site: SiteRef | null) {
  return useQuery({
    queryKey: [TODO_KEY, site?.org, site?.site],
    queryFn: () => sitesApi.todo(site as SiteRef),
    enabled: site !== null,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    // The screen and the poster are taken in another tab, or on another device.
    refetchOnWindowFocus: true,
  });
}

/** Reads what is left to do again after each write of the session. Mounted once. */
export function useTodoRefresh() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onWrite(() => {
      clearTimeout(timer);
      timer = setTimeout(
        () => void queryClient.invalidateQueries({ queryKey: [TODO_KEY] }),
        AFTER_WRITES_MS
      );
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [queryClient]);
}

export function stepsFor(todo: SiteTodo | undefined, role: Role): SetupStep[] {
  if (!todo || (role !== 'admin' && role !== 'editor')) return [];
  return todo.setup.filter((step) => role === 'admin' || !step.admin);
}

/** The account's setup steps, with a toast for each one it takes. */
export function useSetupSteps(todo: SiteTodo | undefined, site: SiteRef, role: Role): SetupStep[] {
  const shown = useRef<{ site: string; done: Set<string> } | null>(null);

  useEffect(() => {
    if (!todo) return;
    const steps = stepsFor(todo, role);
    const place = `${site.org}/${site.site}`;
    const done = new Set(steps.filter((step) => step.done).map((step) => step.key));
    const before = shown.current;
    shown.current = { site: place, done };
    if (!before || before.site !== place) return;

    const taken = steps.filter((step) => step.done && !before.done.has(step.key));
    if (!taken.length) return;
    if (done.size === steps.length) {
      notify.success('Votre restaurant est prêt', 'Toutes les étapes de démarrage sont franchies.');
      return;
    }
    for (const step of taken) notify.success(`Étape franchie : ${SETUP[step.key].label}`);
  }, [todo, role, site.org, site.site]);

  return stepsFor(todo, role);
}
