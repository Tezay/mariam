import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { API, at, collectPolicyViolations, proxyApi } from './support';

const EMAIL = 'demo@mariam.app';
const PASSWORD = process.env.E2E_PASSWORD;
// The demo account holds one site, which the landing opens.
const DASHBOARD = /\/admin\/demo\/[a-z-]+(\/calendar)?$/;
const SESSION_COOKIE = '__Host-Http-session';

// The flow adds a passkey to the demo account: a second attempt would find it there.
test.describe.configure({ retries: 0 });

test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

// With it on, the authenticator answers the address field's request at once, unasked.
async function setPresence(cdp: CDPSession, authenticatorId: string, enabled: boolean) {
  await cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled });
}

async function sessionDaysLeft(page: Page): Promise<number> {
  const cookie = (await page.context().cookies()).find(({ name }) => name === SESSION_COOKIE);
  if (!cookie) throw new Error('No session cookie');
  return cookie.expires === -1 ? 0 : (cookie.expires * 1000 - Date.now()) / 86_400_000;
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'demo' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test('a passkey enrolled after a password sign-in then signs in from the address field', async ({
  page,
}) => {
  test.skip(!PASSWORD, 'E2E_PASSWORD is the password given to flask seed-demo');
  await proxyApi(page);
  const violations = collectPolicyViolations(page);
  // The install page and the guided tours open on a first visit, and are not under test: a
  // tour opening over the account menu would close it.
  await page.addInitScript(() => localStorage.setItem('mariam-pwa-install-done', '1'));
  await page.route(/\/v1\/user\/ui-preferences$/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch({ url: `${API}/v1/user/ui-preferences` });
    const prefs = await response.json();
    for (const key of Object.keys(prefs)) if (key.startsWith('tour')) prefs[key] = true;
    await route.fulfill({ response, json: prefs });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable', { enableUI: false });
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });

  await test.step('a password sign-in enrols the passkey the account must have', async () => {
    await page.goto(at('/login'));
    await expect(page.getByLabel('Rester connecté sur cet appareil')).toBeChecked();
    await page.getByLabel('Adresse e-mail').fill(EMAIL);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD!);
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();

    await expect(page).toHaveURL(/\/admin\/security$/);
    // A password alone keeps no session past the browser's, whatever the box says.
    expect(await sessionDaysLeft(page)).toBe(0);
    await page.getByRole('button', { name: /Empreinte digitale/ }).click();
    await page.getByRole('button', { name: 'Activer avec cet appareil' }).click();
    await expect(page).toHaveURL(DASHBOARD);
    const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
    expect(credentials).toHaveLength(1);
    await setPresence(cdp, authenticatorId, false);
    await signOut(page);
  });

  await test.step('the passkey signs in from the address field', async () => {
    await setPresence(cdp, authenticatorId, true);
    await page.reload();
    await expect(page).toHaveURL(DASHBOARD);
    expect(await sessionDaysLeft(page)).toBeGreaterThan(29);
  });

  await test.step('a page opens while a deployment replaces the page server', async () => {
    // The service worker holds the assets.
    const pageServer = (url: URL) => !/^\/(v1|assets)\//.test(url.pathname);
    await page.route(pageServer, (route) => route.fulfill({ status: 404 }));
    await page.getByRole('button', { name: 'demo' }).click();
    await page.getByRole('menuitem', { name: 'Mon compte' }).click();
    await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible();
    await page.unroute(pageServer);
  });

  await test.step('the dashboard is closed once signed out', async () => {
    await setPresence(cdp, authenticatorId, false);
    await signOut(page);
    await page.goto(at('/admin'));
    await expect(page).toHaveURL(/\/login$/);
  });

  expect(violations).toEqual([]);
});
