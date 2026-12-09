const KEY = 'mariam-screen-id';
// An audience-measurement identifier may live 13 months at most (CNIL): renewed sooner.
const RENEW_AFTER_MS = 365 * 24 * 3600 * 1000;

/** This display's random id, kept on the device to count screens; null where storage is refused. */
export function screenId(now = Date.now()): string | null {
  try {
    const [id, since] = (localStorage.getItem(KEY) ?? '').split('.');
    if (id && now - Number(since) < RENEW_AFTER_MS) return id;
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('');
    localStorage.setItem(KEY, `${fresh}.${now}`);
    return fresh;
  } catch {
    return null;
  }
}
