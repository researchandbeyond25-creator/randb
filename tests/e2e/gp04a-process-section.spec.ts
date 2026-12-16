import { expect, request, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { adminCookies } from './helpers/session';
import { captureProjectOnly } from './helpers/project';
import { publicBody as bodyOf } from './helpers/cms';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-04A-R FIX-04 — the "How it works" section is owner content now.
 *
 * It was the last homepage band whose wording was compiled into the application. The
 * four original steps were migrated into `process_steps` by migration 0002, and this
 * verifies the properties the brief asks for against the running site rather than
 * against the migration: both languages, ordering, enable and disable, add and remove,
 * draft preview, publication isolation, and a layout that follows the step count.
 *
 * WHAT IT DOES NOT TOUCH. The four migrated steps are the owner's real published
 * content. This spec never edits or deletes one. Everything destructive happens to a
 * fifth step it creates itself, marked "GP-04A-R STEP", and removes again. Ordering and
 * the two languages are read from the owner's existing steps, which is the stronger
 * check anyway: it is their wording that had to survive the migration.
 */

const MARK = 'GP-04A-R STEP';

/** The four steps as they were compiled into the dictionary before migration 0002. */
const ORIGINAL = [
  { en: 'Send your requirement', bn: 'রিকোয়ারমেন্ট পাঠান' },
  { en: 'Discussion and quotation', bn: 'আলোচনা ও কোটেশন' },
  { en: 'Start the work', bn: 'কাজ শুরু' },
  { en: 'Delivery and revisions', bn: 'ডেলিভারি ও সংশোধন' },
];

// GP-06 §04.B: this spec edits process steps and site settings, so it needs a disposable namespace.
test.beforeAll(async () => { await requireIsolation(() => test.skip()); });

test.describe('GP-04A-R process section CMS control', () => {
  captureProjectOnly();
  test.describe.configure({ mode: 'serial', timeout: 120_000, retries: 0 });

  let context: BrowserContext;
  let page: Page;
  let anon: APIRequestContext;
  let stepId = '';

  const dialog = () => page.locator('[role="dialog"]');

  test.beforeAll(async ({ browser, baseURL }) => {
    const cookies = await adminCookies(browser, baseURL);
    context = await browser.newContext({ baseURL });
    await context.addCookies(cookies);
    page = await context.newPage();
    anon = await request.newContext({ baseURL });
  });

  test.afterAll(async () => {
    if (stepId) {
      try {
        await page.goto(`/admin/content/process/${stepId}`, { waitUntil: 'load' });
        if ((await page.locator('body').innerText()).includes(MARK)) await destroy();
      } catch {
        /* best effort */
      }
    }
    await anon?.dispose();
    await context?.close();
  });

  async function destroy(): Promise<void> {
    const trigger = page.getByRole('button', { name: 'Delete permanently', exact: true }).first();
    for (let i = 0; i < 6 && !(await dialog().isVisible()); i++) {
      await trigger.click();
      await dialog().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    }
    await expect(dialog()).toBeVisible();
    await dialog().locator('input').fill('delete');
    await dialog().getByRole('button', { name: 'Delete permanently', exact: true }).click();
    await expect(dialog()).toBeHidden({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
  }

  async function act(label: string, confirm: string | RegExp): Promise<void> {
    await page.click(`button[type="submit"]:has-text("${label}")`);
    await expect(page.locator('main'), `after "${label}"`).toContainText(confirm, { timeout: 30_000 });
  }

  // --- what the migration preserved ----------------------------------------

  test('the original four steps are owner records, in both languages, in order', async () => {
    await page.goto('/admin/content/process', { waitUntil: 'load' });
    const list = await page.locator('main').innerText();
    for (const step of ORIGINAL) {
      expect(list, `"${step.en}" is in the admin list`).toContain(step.en);
    }

    // Order is read from the rendered section rather than by searching the whole
    // document: a short step title like "কাজ শুরু" also occurs in other copy on the
    // page, so the first match in the raw HTML is not necessarily this section's.
    await page.goto('/', { waitUntil: 'load' });
    const bnTitles = await page.locator('#process ol > li h3').allInnerTexts();
    expect(bnTitles.map((t) => t.trim())).toEqual(ORIGINAL.map((s) => s.bn));

    await page.goto('/en', { waitUntil: 'load' });
    const enTitles = await page.locator('#process ol > li h3').allInnerTexts();
    expect(enTitles.map((t) => t.trim())).toEqual(ORIGINAL.map((s) => s.en));

    // And the published wording really is what a visitor with no session receives.
    const anonEn = await bodyOf(anon, '/en');
    for (const s of ORIGINAL) expect(anonEn).toContain(s.en);
  });

  test('four steps share one desktop row, which is what the rail is for', async () => {
    await page.goto('/en', { waitUntil: 'load' });
    const list = page.locator('#process ol');
    await expect(list).toHaveCount(1);
    await expect(list.locator('> li')).toHaveCount(4);
    await expect(list).toHaveClass(/lg:grid-cols-4/);
  });

  // --- add, order, publish --------------------------------------------------

  test('a new step can be added as a draft, invisible to visitors', async () => {
    await page.goto('/admin/content/process/new', { waitUntil: 'load' });
    await page.fill('#title_bn', `${MARK} — বাংলা শিরোনাম`);
    await page.fill('#title_en', `${MARK} English title`);
    await page.fill('#text_bn', `${MARK} — এটি একটি পরীক্ষামূলক ধাপ, প্রকৃত প্রক্রিয়ার অংশ নয়।`);
    await page.fill('#text_en', `${MARK} — a synthetic step used to verify the editor. Not part of the real process.`);
    await page.fill('#sort_order', '99');
    await page.click('button[type="submit"]:has-text("Create as draft")');
    // The redirect carries `?saved=1`, so the id pattern must not be anchored to the
    // end of the URL.
    await page.waitForURL(/\/admin\/content\/process\/\d+(\?|$)/, { timeout: 30_000 });
    stepId = page.url().match(/\/process\/(\d+)/)?.[1] ?? '';
    expect(stepId).toMatch(/^\d+$/);

    // A draft step is not on either public page.
    expect(await bodyOf(anon, '/en')).not.toContain(`${MARK} English title`);
    expect(await bodyOf(anon, '/')).not.toContain(`${MARK} — বাংলা শিরোনাম`);
  });

  test('the draft is visible in preview before it is published', async () => {
    // The admin preview screen renders `/preview/<lang>` in frames; those routes are
    // the ones that read the draft bundle, and they sit behind the admin session.
    for (const lang of ['en', 'bn'] as const) {
      const preview = await page.request.get(`/preview/${lang}`);
      expect(preview.status(), `/preview/${lang} is reachable to the owner`).toBe(200);
      expect(await preview.text(), `the draft step is in the ${lang} preview`).toContain(MARK);
    }

    // And a visitor cannot reach the preview. `requireAdmin` redirects to the login
    // screen, so the followed status is 200 — asserting on that would prove nothing.
    // What matters is where the request lands and that no draft comes back with it.
    const visitor = await anon.get('/preview/en', { failOnStatusCode: false });
    expect(visitor.url(), 'a visitor is sent to the login screen').toContain('/admin/login');
    expect(await visitor.text(), 'no draft reaches a visitor').not.toContain(MARK);

    const unfollowed = await anon.get('/preview/en', { maxRedirects: 0, failOnStatusCode: false });
    expect([302, 303, 307]).toContain(unfollowed.status());
  });

  test('publishing it puts it on both public pages, last, and renumbers nothing', async () => {
    await page.goto(`/admin/content/process/${stepId}`, { waitUntil: 'load' });
    await act('Publish', /published|On the website/i);

    const en = await bodyOf(anon, '/en');
    expect(en).toContain(`${MARK} English title`);
    // sort_order 99 puts it after the four originals.
    expect(en.indexOf(`${MARK} English title`)).toBeGreaterThan(en.indexOf('Delivery and revisions'));

    const bn = await bodyOf(anon, '/');
    expect(bn).toContain(`${MARK} — বাংলা শিরোনাম`);
  });

  test('with five steps the layout wraps instead of forcing a five-column rail', async () => {
    await page.goto('/en', { waitUntil: 'load' });
    const list = page.locator('#process ol');
    await expect(list.locator('> li')).toHaveCount(5);
    // Beyond four it is a three-column wrap, and the single-row rail is dropped.
    await expect(list).toHaveClass(/lg:grid-cols-3/);
    await expect(list).not.toHaveClass(/lg:grid-cols-5/);
  });

  test('the numbering follows position, so it is 01 to 05 with no gap', async () => {
    const numbers = await page.locator('#process ol > li span[aria-hidden]').allInnerTexts();
    const printed = numbers.map((n) => n.trim()).filter((n) => /^0\d$/.test(n));
    expect(printed).toEqual(['01', '02', '03', '04', '05']);
  });

  // --- edit isolation -------------------------------------------------------

  test('editing a published step does not change the website until it is published', async () => {
    await page.goto(`/admin/content/process/${stepId}`, { waitUntil: 'load' });
    await page.fill('#title_en', `${MARK} edited title`);
    await act('Save as draft', /saved|unpublished changes/i);

    // Visitors still read the published wording.
    const en = await bodyOf(anon, '/en');
    expect(en).toContain(`${MARK} English title`);
    expect(en).not.toContain(`${MARK} edited title`);

    await act('Publish the changes', /published/i);
    const after = await bodyOf(anon, '/en');
    expect(after).toContain(`${MARK} edited title`);
  });

  // --- disable and remove ---------------------------------------------------

  test('taking the step off the website removes it from both pages', async () => {
    await page.goto(`/admin/content/process/${stepId}`, { waitUntil: 'load' });
    await act('Take off the website', /not on the website|draft/i);
    expect(await bodyOf(anon, '/en')).not.toContain(`${MARK} edited title`);
    expect(await bodyOf(anon, '/')).not.toContain(`${MARK} — বাংলা শিরোনাম`);
  });

  /**
   * Switching the section off is a draft change, like every other content change: the
   * live page keeps the published layout until the homepage itself is published.
   *
   * This test deliberately never publishes the homepage. Doing so would push a layout
   * change the owner did not ask for onto their live site, and the isolation is the
   * interesting property anyway — the toggle is visible in preview immediately and
   * invisible to visitors until it is published.
   */
  test('switching the section off is a draft change, not a live one', async () => {
    await page.goto('/admin/pages/home/process', { waitUntil: 'load' });
    await page.uncheck('#enabled');
    await act('Save as draft', /saved/i);

    // Preview, which reads the draft, has dropped the section.
    const preview = await (await page.request.get('/preview/en')).text();
    expect(preview).not.toContain('Delivery and revisions');

    // Visitors still see it, because the homepage has not been published since.
    expect(await bodyOf(anon, '/en')).toContain('Delivery and revisions');

    // Put the owner's setting back exactly as it was.
    await page.goto('/admin/pages/home/process', { waitUntil: 'load' });
    await page.check('#enabled');
    await act('Save as draft', /saved/i);
    const restored = await (await page.request.get('/preview/en')).text();
    expect(restored).toContain('Delivery and revisions');
    expect(await bodyOf(anon, '/en')).toContain('Delivery and revisions');
  });

  test('the test step is removed and the owner is left with their four', async () => {
    await page.goto(`/admin/content/process/${stepId}`, { waitUntil: 'load' });
    await expect(page.locator('body')).toContainText(MARK);
    await destroy();
    stepId = '';

    await page.goto('/en', { waitUntil: 'load' });
    await expect(page.locator('#process ol > li')).toHaveCount(4);
    const en = await bodyOf(anon, '/en');
    for (const step of ORIGINAL) expect(en).toContain(step.en);
    expect(en).not.toContain(MARK);
  });
});
