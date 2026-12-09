const RECOVERY_KEY = 'mariam-build-recovery';
const RETRY_AFTER_MS = 10 * 60_000;

// Chrome, Firefox and Safari word a failed module load each their own way; the last
// one is a module whose cached copy no longer matches what imports it.
const MODULE_LOAD_ERRORS = [
  /dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /provide an export named/i,
];

let started = false;

export function isModuleLoadError(error: unknown): boolean {
  return (
    error instanceof Error && MODULE_LOAD_ERRORS.some((pattern) => pattern.test(error.message))
  );
}

/** Whether a reload may still mend this error: once per ten minutes, so it never loops. */
export function canRecover(error: unknown): boolean {
  if (!isModuleLoadError(error)) return false;
  try {
    return Date.now() - Number(sessionStorage.getItem(RECOVERY_KEY) ?? 0) > RETRY_AFTER_MS;
  } catch {
    return false;
  }
}

/**
 * Reloads onto the current build with the service worker's caches emptied. The worker
 * stays registered: unregistering it would drop the browser's push subscriptions.
 */
export async function recover(): Promise<void> {
  if (started) return;
  started = true;
  try {
    sessionStorage.setItem(RECOVERY_KEY, String(Date.now()));
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    }
  } finally {
    window.location.reload();
  }
}
