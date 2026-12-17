import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-06 §06 — the consent acceptance gate.
 *
 * Eight checks that have to hold before any optional tracking is allowed to exist. Each one
 * is written as a separate test so a failure names the rule it broke rather than "the gate".
 *
 * How the checks observe tracking, rather than trusting the page to say it is not tracking:
 *
 *   * **Cookies.** `rb_vid` and `rb_sid` are the only first-party identity cookies, and they
 *     are set by the server. Their absence is the evidence that no identifier was created.
 *   * **Requests.** Every request the page makes is recorded. A POST to `/api/analytics` is
 *     optional collection; a request to a host that is not this site's is third-party.
 *
 * This spec writes consent records, so it refuses to run outside a disposable namespace:
 * `npm run test:e2e:isolated -- gp06-consent-gate.spec.ts`.
 */

test.beforeAll(async () => {
  await requireIsolation(() => test.skip());
});

const BANNER = { name: 'Cookie preferences' };
const ACCEPT_ALL = 'Allow everything';
const REJECT_ALL = 'Allow nothing optional';
const CUSTOMIZE = 'Choose what to allow';
const SAVE = 'Save preferences';
const MANAGE = 'Cookie preferences';

type Watch = {
  /** POSTs to the first-party collection endpoint. */
  collection: string[];
  /** Requests to any host other than this site's. */
  thirdParty: string[];
};

/** Records what the page asked the network for, so "nothing ran" can be checked rather than assumed. */
function watch(page: Page, origin: string): Watch {
  const found: Watch = { collection: [], thirdParty: [] };
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(origin)) {
      if (request.method() === 'POST' && url.includes('/api/analytics')) found.collection.push(url);
      return;
    }
    // data: and about: are not network destinations.
    if (/^(data|about|blob):/.test(url)) return;
    found.thirdParty.push(url);
  });
  return found;
}

async function identityCookies(context: BrowserContext): Promise<string[]> {
  const cookies = await context.cookies();
  return cookies.filter((c) => c.name === 'rb_vid' || c.name === 'rb_sid').map((c) => c.name);
}

async function consentCookie(context: BrowserContext): Promise<string | undefined> {
  return (await context.cookies()).find((c) => c.name === 'rb_consent')?.value;
}

/** What the server itself says this browser is permitted, which is the decision that enforcement uses. */
async function serverState(page: Page): Promise<{ status: string; analytics: boolean; marketing: boolean }> {
  const response = await page.request.get('/api/consent?lang=en');
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as { status: string; analytics: boolean; marketing: boolean };
}

async function openCustomize(page: Page): Promise<void> {
  await page.getByRole('region', BANNER).getByRole('button', { name: CUSTOMIZE }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test.describe('GP-06 consent acceptance gate', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('1 — nothing optional runs before a decision exists', async ({ page, baseURL }) => {
    const seen = watch(page, baseURL!);
    await page.goto('/en');
    await expect(page.getByRole('region', BANNER)).toBeVisible();
    // Give any tracker that was going to start the time to have started.
    await page.waitForTimeout(1500);

    expect(await identityCookies(page.context())).toEqual([]);
    expect(seen.collection).toEqual([]);
    expect(seen.thirdParty).toEqual([]);
    expect((await serverState(page)).status).toBe('unresolved');
  });

  test('2 — refusing everything leaves no identifier and sends no event', async ({ page, baseURL }) => {
    const seen = watch(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: REJECT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();

    // Navigate and interact: a refusal that only holds until the next page is not a refusal.
    await page.goto('/en/services');
    await page.waitForTimeout(1500);

    expect(await identityCookies(page.context())).toEqual([]);
    expect(seen.collection).toEqual([]);
    expect(seen.thirdParty).toEqual([]);

    const state = await serverState(page);
    expect(state).toMatchObject({ status: 'resolved', analytics: false, marketing: false });
    // The refusal is remembered in the consent cookie, not by giving the visitor an analytics id.
    expect(await consentCookie(page.context())).toBeTruthy();
  });

  test('3 — allowing analytics does not allow marketing', async ({ page }) => {
    await page.goto('/en');
    await openCustomize(page);
    const boxes = page.getByRole('dialog').getByRole('checkbox');
    await boxes.nth(0).check(); // analytics
    await expect(boxes.nth(1)).not.toBeChecked(); // marketing stays off
    await page.getByRole('dialog').getByRole('button', { name: SAVE }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    expect(await serverState(page)).toMatchObject({ status: 'resolved', analytics: true, marketing: false });
  });

  test('4 — allowing marketing does not quietly allow analytics', async ({ page }) => {
    await page.goto('/en');
    await openCustomize(page);
    const boxes = page.getByRole('dialog').getByRole('checkbox');
    await boxes.nth(1).check(); // marketing
    await expect(boxes.nth(0)).not.toBeChecked(); // analytics stays off
    await page.getByRole('dialog').getByRole('button', { name: SAVE }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    const state = await serverState(page);
    expect(state).toMatchObject({ status: 'resolved', analytics: false, marketing: true });
    // No analytics permission, so no visitor or session identifier may exist.
    expect(await identityCookies(page.context())).toEqual([]);
  });

  test('5 — withdrawing stops collection and removes the identifiers', async ({ page, baseURL }) => {
    const seen = watch(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: ACCEPT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();

    // Collection starts only now, which is itself the proof that it was waiting.
    await page.goto('/en/services');
    await expect.poll(() => seen.collection.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await identityCookies(page.context())).sort()).toEqual(['rb_sid', 'rb_vid']);

    // Withdraw through the footer control, as a visitor would.
    await page.getByRole('contentinfo').getByRole('button', { name: MANAGE }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const boxes = dialog.getByRole('checkbox');
    await boxes.nth(0).uncheck();
    await boxes.nth(1).uncheck();
    await dialog.getByRole('button', { name: SAVE }).click();
    await expect(dialog).toBeHidden();

    expect(await serverState(page)).toMatchObject({ status: 'resolved', analytics: false, marketing: false });
    // The server's answer above is the authority and is asserted outright. The browser's
    // cookie store is read with a short bounded poll, because a collection request already
    // in flight when the visitor saves can still be applying its own Set-Cookie headers at
    // this instant. The bound is five seconds and the expectation is unchanged — the
    // cookies must be gone — so this waits for the browser, it does not excuse the server.
    await expect.poll(async () => await identityCookies(page.context()), { timeout: 5_000 }).toEqual([]);

    // Reload and browse: a withdrawal that a reload undoes is not a withdrawal.
    const before = seen.collection.length;
    await page.goto('/en');
    await page.goto('/en/services');
    await page.waitForTimeout(1500);
    expect(seen.collection.length).toBe(before);
    expect(await identityCookies(page.context())).toEqual([]);
  });

  test('6 — an inquiry can be submitted with nothing optional allowed', async ({ page, baseURL }) => {
    const seen = watch(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: REJECT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();

    // Submitted through the API the public form posts to, so the check is about the server's
    // acceptance rather than about this spec's ability to drive a multi-step form.
    const response = await page.request.post('/api/inquiries?lang=en', {
      headers: { origin: baseURL!, referer: `${baseURL}/en` },
      multipart: {
        name: 'GP-06 Gate Check',
        email: 'gp06-gate@example.invalid',
        phone: '+8801700000000',
        contact_method: 'email',
        service: 'other',
        budget_range: 'not_sure',
        description: 'Submitted by the GP-06 consent gate with no optional permission granted at all.',
        lang: 'en',
      },
    });
    expect(response.status(), await response.text()).toBeLessThan(400);

    // Still no identifier, and still nothing collected.
    expect(await identityCookies(page.context())).toEqual([]);
    expect(seen.collection).toEqual([]);
  });

  test('7 — a decision survives navigation and a reload', async ({ page }) => {
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: REJECT_ALL }).click();
    await expect(page.getByRole('region', BANNER)).toBeHidden();

    for (const path of ['/en/services', '/en/cookies', '/', '/en']) {
      await page.goto(path);
      // The banner does not come back, which is what "asked once" means.
      await expect(page.getByRole('region', BANNER)).toBeHidden();
    }
    await page.reload();
    await expect(page.getByRole('region', BANNER)).toBeHidden();
    expect(await serverState(page)).toMatchObject({ status: 'resolved', analytics: false, marketing: false });
  });

  test('8 — no third-party request is made while permission is denied', async ({ page, baseURL }) => {
    const seen = watch(page, baseURL!);
    await page.goto('/en');
    await page.getByRole('region', BANNER).getByRole('button', { name: REJECT_ALL }).click();
    for (const path of ['/en/services', '/en/privacy', '/en/cookies', '/']) {
      await page.goto(path);
    }
    await page.waitForTimeout(1500);
    expect(seen.thirdParty, `third-party requests: ${seen.thirdParty.join(', ')}`).toEqual([]);
  });
});
