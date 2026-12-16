import { expect, test, type Page } from '@playwright/test';
import { Client } from 'pg';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-06.3 / GAP-06-02 — the browser integration runtime, observed.
 *
 * The unit tests pin what the runtime is allowed to load and send. This spec checks that
 * the component actually does it, in a real browser, with two destinations switched to
 * 'live' inside a disposable namespace — a state the admin panel deliberately cannot
 * produce, because GP-06 does not allow an administrator to activate live tracking.
 *
 * **No vendor is contacted.** Every request to a vendor host is intercepted and answered
 * with a local stub that records what the page asked of it. The interception is set up
 * before the first navigation of every test, so a request that escaped it would fail the
 * test rather than reach Meta or Google: `vendorRequests` records the attempt and
 * `otherHosts` records anything that was not on the stub list at all.
 *
 * Runs only against an isolated database: `npm run test:e2e:isolated -- gp06-tag-runtime.spec.ts`.
 */

test.beforeAll(async () => {
  await requireIsolation(() => test.skip());
});

const ACCEPT_ALL = 'Allow everything';
const REJECT_ALL = 'Allow nothing optional';
const CUSTOMIZE = 'Choose what to allow';
const SAVE = 'Save preferences';
const BANNER = { name: 'Cookie preferences' };

const PIXEL_ID = '1234567890';
const GA4_ID = 'G-TESTID1234';

function localClient(): Client {
  const url = process.env.DATABASE_URL ?? '';
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('Refusing to change integration configuration: DATABASE_URL is not local.');
  }
  return new Client({ connectionString: url });
}

/**
 * Switches destinations on for the duration of the spec, and off again afterwards.
 *
 * Only ever inside a disposable namespace — `requireIsolation` above has already refused
 * anything else — and the teardown restores 'disabled' so a namespace that is somehow
 * reused is left in the shipped state.
 */
async function setMode(mode: 'live' | 'disabled'): Promise<void> {
  const client = localClient();
  await client.connect();
  try {
    await client.query(
      `UPDATE marketing_integrations
          SET mode = $1,
              public_id = CASE WHEN $1 = 'live' THEN CASE key WHEN 'meta_pixel' THEN $2 ELSE $3 END ELSE public_id END
        WHERE key IN ('meta_pixel', 'ga4')`,
      [mode, PIXEL_ID, GA4_ID],
    );
  } finally {
    await client.end();
  }
}

type Observed = {
  /** Vendor URLs the page asked for. Each was answered by a local stub. */
  vendorRequests: string[];
  /** Any other non-same-origin request: there should never be one. */
  otherHosts: string[];
};

const VENDOR_PATTERNS = [
  '**/connect.facebook.net/**',
  '**/www.googletagmanager.com/**',
  '**/www.google-analytics.com/**',
  '**/www.facebook.com/**',
  '**/googleadservices.com/**',
];

/**
 * Intercepts every vendor host and records what was asked for.
 *
 * The Meta stub completes the loader contract the runtime starts: the real fbevents.js
 * assigns `fbq.callMethod`, so the stub assigns one that records its arguments and drains
 * the queue the runtime filled before the script arrived. That is what makes "the pixel
 * received Lead with this event id" observable without a pixel.
 */
async function intercept(page: Page, origin: string): Promise<Observed> {
  const observed: Observed = { vendorRequests: [], otherHosts: [] };

  await page.addInitScript(() => {
    (window as unknown as { __metaCalls: unknown[][] }).__metaCalls = [];
  });

  for (const pattern of VENDOR_PATTERNS) {
    await page.route(pattern, async (route) => {
      observed.vendorRequests.push(route.request().url());
      const url = route.request().url();
      const body = url.includes('fbevents.js')
        ? `(function(){var f=window.fbq;if(!f)return;f.callMethod=function(){window.__metaCalls.push(Array.prototype.slice.call(arguments));};
           var q=f.queue||[];for(var i=0;i<q.length;i++){f.callMethod.apply(null,q[i]);}f.queue=[];window.__metaLoaded=true;})();`
        : `window.__googleLoaded=true;`;
      await route.fulfill({ status: 200, contentType: 'application/javascript', body });
    });
  }

  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(origin) || /^(data|about|blob):/.test(url)) return;
    if (VENDOR_PATTERNS.some((pattern) => url.includes(pattern.replace(/^\*\*\/|\/\*\*$/g, '')))) return;
    observed.otherHosts.push(url);
  });

  return observed;
}

const metaCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __metaCalls?: unknown[][] }).__metaCalls ?? []);

/**
 * Waits for a page view to reach the pixel.
 *
 * An acceptance travels to the server, comes back, is answered by `/api/marketing/tags`,
 * fetches the vendor library and only then drains the buffered page view. A fixed sleep
 * either passes by luck or fails for a reason unrelated to the behaviour under test, which
 * is exactly how the mobile project failed this spec once before.
 */
const waitForPageViews = (page: Page, count: number) =>
  expect
    .poll(async () => (await metaCalls(page)).filter((call) => call[1] === 'PageView').length, {
      timeout: 15_000,
    })
    .toBe(count);

const dataLayer = (page: Page) =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? [])));

test.describe('GP-06 browser integration runtime', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test.beforeAll(async () => {
    await setMode('live');
    // Compile the two documents this spec visits before any assertion depends on them.
    // `next dev` builds a route on its first request, and that build is slower than the
    // five seconds the banner is given to appear — an environmental cost, not a product
    // delay, so it is paid here rather than hidden behind a longer assertion timeout.
    const origin = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3141';
    for (const path of ['/en', '/en/cookies', '/api/marketing/tags', '/api/consent?lang=en']) {
      await fetch(`${origin}${path}`).catch(() => undefined);
    }
  });

  test.afterAll(async () => {
    await setMode('disabled');
  });

  test('1 — loads no vendor script before a decision exists', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await expect(page.getByRole('region', BANNER)).toBeVisible();
    await page.waitForTimeout(1500);

    expect(seen.vendorRequests).toEqual([]);
    expect(seen.otherHosts).toEqual([]);
    // Not merely unloaded: the vendor globals do not exist.
    expect(await page.evaluate(() => typeof (window as unknown as { fbq?: unknown }).fbq)).toBe('undefined');
    expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe('undefined');
  });

  test('2 — loads no vendor script after a refusal', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: REJECT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();
    await page.waitForTimeout(1500);
    await page.reload();
    await page.waitForTimeout(1500);

    expect(seen.vendorRequests).toEqual([]);
    expect(seen.otherHosts).toEqual([]);
  });

  test('3 — loads both destinations on an acceptance and sends the page view once', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: ACCEPT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();
    await waitForPageViews(page, 1);

    expect(seen.vendorRequests.some((url) => url.includes('fbevents.js'))).toBe(true);
    expect(seen.vendorRequests.some((url) => url.includes(`gtag/js?id=${GA4_ID}`))).toBe(true);
    expect(seen.otherHosts).toEqual([]);

    const calls = await metaCalls(page);
    expect(calls.some((call) => call[0] === 'init' && call[1] === PIXEL_ID)).toBe(true);

    const pageViews = calls.filter((call) => call[0] === 'track' && call[1] === 'PageView');
    expect(pageViews).toHaveLength(1);
    // The event id is carried so the Conversions API delivery of the same fact dedupes.
    expect(pageViews[0][3]).toMatchObject({ eventID: expect.any(String) });

    const layer = await dataLayer(page);
    const flat = JSON.stringify(layer);
    // Default denied is pushed before the update, and before any library is configured.
    const defaultIndex = flat.indexOf('"default"');
    const updateIndex = flat.indexOf('"update"');
    expect(defaultIndex).toBeGreaterThan(-1);
    expect(updateIndex).toBeGreaterThan(defaultIndex);
    expect(flat).toContain('"ad_storage":"granted"');
    expect(flat).toContain('"analytics_storage":"granted"');
  });

  test('4 — an analytics-only decision loads Google and not Meta', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: CUSTOMIZE }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('checkbox').first().check();
    await dialog.getByRole('button', { name: SAVE }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();
    await expect
      .poll(async () => seen.vendorRequests.some((url) => url.includes(`gtag/js?id=${GA4_ID}`)), { timeout: 15_000 })
      .toBe(true);

    expect(seen.vendorRequests.some((url) => url.includes(`gtag/js?id=${GA4_ID}`))).toBe(true);
    expect(seen.vendorRequests.some((url) => url.includes('facebook'))).toBe(false);
    expect(await page.evaluate(() => typeof (window as unknown as { fbq?: unknown }).fbq)).toBe('undefined');

    const flat = JSON.stringify(await dataLayer(page));
    expect(flat).toContain('"analytics_storage":"granted"');
    // The marketing signals stay denied: one permission is not read as the other.
    expect(flat).toContain('"ad_storage":"denied"');
    expect(flat).toContain('"ad_user_data":"denied"');
  });

  test('5 — a withdrawal revokes consent and stops further events', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: ACCEPT_ALL }).click();
    await waitForPageViews(page, 1);
    const before = (await metaCalls(page)).length;
    expect(before).toBeGreaterThan(0);

    // Reopen from the footer and refuse everything optional.
    await page.getByRole('contentinfo').getByRole('button', { name: 'Cookie preferences' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const boxes = dialog.getByRole('checkbox');
    await boxes.nth(0).uncheck();
    await boxes.nth(1).uncheck();
    await dialog.getByRole('button', { name: SAVE }).click();

    // Polled, not slept on: the withdrawal travels to the server and back before the
    // runtime can revoke anything, and a fixed wait either passes by luck or fails for a
    // reason that has nothing to do with the behaviour under test.
    await expect
      .poll(async () => (await metaCalls(page)).some((call) => call[0] === 'consent' && call[1] === 'revoke'), {
        timeout: 10_000,
      })
      .toBe(true);
    const afterWithdrawal = await metaCalls(page);

    const flat = JSON.stringify(await dataLayer(page));
    expect(flat.lastIndexOf('"ad_storage":"denied"')).toBeGreaterThan(flat.indexOf('"ad_storage":"granted"'));

    // A further interaction sends nothing new to the pixel.
    const countBefore = afterWithdrawal.filter((call) => call[0] === 'track').length;
    // Bounded on purpose. An unbounded `click` auto-waits for its element, so on a page with
    // no contact link it would spend the whole test budget waiting and the `catch` would run
    // far too late to mean "there was nothing to click" — the same mistake that made the
    // GP-03 screenshot spec look like a product hang.
    const contact = page.locator('a[href^="mailto:"], a[href^="tel:"]').first();
    if (await contact.count()) await contact.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const countAfter = (await metaCalls(page)).filter((call) => call[0] === 'track').length;
    expect(countAfter).toBe(countBefore);
    expect(seen.otherHosts).toEqual([]);
  });

  /**
   * The public site is one page with in-page anchors, so there is no route-to-route client
   * navigation to count here — an earlier version of this check clicked the "services" link,
   * which is `#services`, and then asserted a second page view that the architecture never
   * produces. What is worth checking is the real navigation this site does have: a move to
   * another document, after which the runtime must come back up and count that page exactly
   * once, rather than not at all or twice.
   */
  test('6 — a navigation to another page counts it exactly once', async ({ page, baseURL }) => {
    const seen = await intercept(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: ACCEPT_ALL }).click();
    await waitForPageViews(page, 1);

    // A real second document, reached with the decision already taken.
    await page.goto('/en/cookies');
    await waitForPageViews(page, 1);
    // Settle, so a second page view that should not exist has time to appear and fail this.
    await page.waitForTimeout(1500);

    // The recorder is per document, so this counts the new page on its own terms.
    const views = (await metaCalls(page)).filter((call) => call[1] === 'PageView');
    expect(views).toHaveLength(1);
    expect(views[0][3]).toMatchObject({ eventID: expect.any(String) });
    expect(seen.otherHosts).toEqual([]);
  });
});
