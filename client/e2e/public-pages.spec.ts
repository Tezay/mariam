import { devices, expect, test, type APIRequestContext } from '@playwright/test';
import { addDays, parisToday, weekdayOf } from '../src/lib/date-utils';
import { API, at, collectErrors, collectPolicyViolations, proxyApi } from './support';

interface Site {
  slug: string;
  name: string;
}

async function sitesOf(request: APIRequestContext, org: string): Promise<Site[]> {
  const response = await request.get(`${API}/v1/orgs/${org}/sites`);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { items: Site[] }).items;
}

interface Category {
  items?: { dish: { name: string } }[];
  subcategories?: Category[];
}

function dishNames(categories: Category[]): string[] {
  return categories.flatMap((category) => [
    ...(category.items ?? []).map((item) => item.dish.name),
    ...dishNames(category.subcategories ?? []),
  ]);
}

async function dishesOf(request: APIRequestContext, org: string, slug: string, day: string) {
  const response = await request.get(`${API}/v1/orgs/${org}/sites/${slug}/menus/${day}`);
  expect(response.ok()).toBe(true);
  return dishNames(((await response.json()) as { categories: Category[] }).categories);
}

/** The demo publishes no menu at weekends. */
function latestWeekday(): string {
  const today = parisToday();
  return addDays(today, Math.min(0, 4 - weekdayOf(today)));
}

// A refresh can still be in flight when a test ends.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('an organization lists its sites', async ({ page, request }) => {
    const sites = await sitesOf(request, 'demo');
    expect(sites.length).toBeGreaterThan(1);
    await page.goto(at('/demo'));
    const list = page.getByRole('list', { name: 'Restaurants' });
    for (const site of sites)
      await expect(list.getByText(site.name, { exact: true })).toBeVisible();
  });

  test('a site page shows the dishes the API returns for the day', async ({ page, request }) => {
    const [site] = await sitesOf(request, 'demo');
    const day = latestWeekday();
    const dishes = await dishesOf(request, 'demo', site.slug, day);
    expect(dishes.length).toBeGreaterThan(0);
    await page.goto(at(`/demo/${site.slug}${day === parisToday() ? '' : `?date=${day}`}`));

    await expect(page.getByRole('heading', { level: 1, name: site.name })).toBeVisible();
    for (const dish of dishes) await expect(page.getByText(dish).first()).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
  });
});

test('the public pages hydrate without an error', async ({ page, request }) => {
  const [site] = await sitesOf(request, 'demo');
  await proxyApi(page);
  const errors = collectErrors(page);
  for (const path of ['/demo', `/demo/${site.slug}`, '/privacy']) {
    await page.goto(at(path), { waitUntil: 'networkidle' });
  }
  expect(errors).toEqual([]);
});

test('the public pages and the sign-in break no rule of the policy', async ({ page, request }) => {
  const [site] = await sitesOf(request, 'demo');
  await proxyApi(page);
  const violations = collectPolicyViolations(page);
  for (const path of [
    '/demo',
    `/demo/${site.slug}`,
    `/demo/${site.slug}/tv`,
    '/privacy',
    '/login',
  ]) {
    await page.goto(at(path), { waitUntil: 'networkidle' });
  }
  expect(violations).toEqual([]);
});

test('changing the day of a site page asks the server nothing', async ({ page, request }) => {
  const [site] = await sitesOf(request, 'demo');
  await proxyApi(page);
  await page.goto(at(`/demo/${site.slug}`), { waitUntil: 'networkidle' });
  const asked: string[] = [];
  page.on('request', (sent) => {
    if (sent.resourceType() === 'document' || /\.data(\?|$)/.test(sent.url()))
      asked.push(sent.url());
  });

  const days = page
    .getByRole('navigation', { name: 'Jour du menu' })
    .getByRole('link')
    .filter({ hasText: /\S/ });
  await days.nth(1).click();
  await expect(days.nth(1)).toHaveAttribute('aria-current', 'date');
  await days.nth(0).click();
  await expect(days.nth(0)).toHaveAttribute('aria-current', 'date');

  expect(asked).toEqual([]);
});

test('the TV display shows its site', async ({ page, request }) => {
  const [site] = await sitesOf(request, 'demo');
  await proxyApi(page);
  await page.goto(at(`/demo/${site.slug}/tv`));
  await expect(page.getByText(site.name, { exact: true })).toBeVisible();
});

test.describe('the notifications panel', () => {
  test('opens from the bell on a phone', async ({ page, request }) => {
    const [site] = await sitesOf(request, 'demo');
    await page.setViewportSize({ width: 390, height: 844 });
    await proxyApi(page);
    const errors = collectErrors(page);
    await page.goto(at(`/demo/${site.slug}`), { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: 'Recevoir les notifications' }).click();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await expect(panel.getByText(site.name)).toBeVisible();
    await expect(panel).toHaveCSS('bottom', '0px');
    expect(errors).toEqual([]);
  });

  test('opens beside the page on a wide screen', async ({ page, request }) => {
    const [site] = await sitesOf(request, 'demo');
    await page.setViewportSize({ width: 1440, height: 900 });
    await proxyApi(page);
    await page.goto(at(`/demo/${site.slug}`), { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: 'Recevoir le menu chaque jour' }).first().click();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await expect(panel.getByText(site.name)).toBeVisible();
    await expect(panel).toHaveCSS('right', '0px');
    await expect(panel).toHaveCSS('top', '0px');
  });
});

test.describe('under a dark system theme', () => {
  test.use({ colorScheme: 'dark' });

  test('the site page turns dark, the TV stays light', async ({ page, request }) => {
    const [site] = await sitesOf(request, 'demo');
    await proxyApi(page);
    await page.goto(at(`/demo/${site.slug}`));
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.goto(at(`/demo/${site.slug}/tv`));
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  });
});

test('« Autour de moi » finds the visitor and gives the distances', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 48.85, longitude: 2.35 });
  await proxyApi(page);
  await page.goto(at('/demo'));

  await page.getByRole('button', { name: 'Autour de moi' }).click();

  await expect(page.getByText(/\d\skm/).first()).toBeVisible();
});

const { userAgent, isMobile, hasTouch } = devices['Pixel 7'];
for (const [screen, options] of Object.entries({
  'a small phone': { viewport: { width: 375, height: 550 }, userAgent, isMobile, hasTouch },
  'a low window': { viewport: { width: 1280, height: 600 } },
})) {
  test.describe(`on ${screen}`, () => {
    test.use(options);

    test('signing in fits without scrolling, whatever the text size chosen', async ({ page }) => {
      await page.addInitScript(() =>
        localStorage.setItem('mariam-display', JSON.stringify({ textSize: 'larger' }))
      );
      await page.goto(at('/login'));
      await expect(page.getByText('Rester connecté sur cet appareil')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
      ).toBe(0);
    });
  });
}
