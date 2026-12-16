import { expect, request, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import path from 'node:path';
import { adminCookies } from './helpers/session';
import { captureProjectOnly } from './helpers/project';
import { requireIsolation } from './helpers/isolation';
import {
  act as actOn,
  confirmDestructive as confirmOn,
  createDraft as createDraftIn,
  publicBody as readPublic,
  publicStatus as statusOf,
  removeCreated,
  type Created,
  type Entity,
} from './helpers/cms';

/**
 * GP-04 §10 — the owner's own workflow, driven through the real admin panel.
 *
 * One record is taken all the way round for each of the three new showcase entities:
 * create as draft, confirm it is invisible to the public, preview it, publish it, see
 * it on the website and in the sitemap, edit it without the edit reaching visitors,
 * publish the edit, then take it off the website and confirm it is gone from every
 * public surface. Nothing is asserted from the database directly: the point is that
 * the owner can do this with no help, so every step is a click or a keystroke.
 *
 * TEST DATA. Every record this spec creates is labelled "GP-04 TEST" in its name and
 * its web address begins `gp04-test-`. The brief forbids fictional business content,
 * so nothing here pretends to be real work: the text says it is a test. The final test
 * deletes everything it created, matching on those identifiers only — it never deletes
 * a record it did not create. The database is the local development database and the
 * media file is written to the local upload directory; neither production database nor
 * the private R2 bucket is touched.
 */

const MARK = 'GP-04 TEST';
const PRODUCT_SLUG = 'gp04-test-product';
const PROJECT_SLUG = 'gp04-test-project';
const CASE_SLUG = 'gp04-test-case-study';
const IMAGE = path.join(__dirname, 'fixtures', 'gp04-test-swatch.png');

const created: Created[] = [];
let mediaId = '';

// GP-06 §04.B: this spec creates and publishes CMS records, so it needs a disposable namespace.
test.beforeAll(async () => { await requireIsolation(() => test.skip()); });

test.describe('GP-04 owner workflow', () => {
  captureProjectOnly();
  // Serial because each step builds on the one before. No retries: a retry would run
  // createDraft again and collide with the record the first attempt already made.
  test.describe.configure({ mode: 'serial', timeout: 90_000, retries: 0 });

  let context: BrowserContext;
  let page: Page;
  /** A request context with no admin cookie: this is what a visitor gets. */
  let anon: APIRequestContext;

  test.beforeAll(async ({ browser, baseURL }) => {
    const cookies = await adminCookies(browser, baseURL);
    context = await browser.newContext({ baseURL });
    await context.addCookies(cookies);
    page = await context.newPage();
    anon = await request.newContext({ baseURL });
  });

  test.afterAll(async () => {
    // Best-effort teardown, so a failure part-way through cannot leave test records
    // behind for the next run to collide with. The cleanup test below is the one that
    // asserts removal; this only covers the path where that test never ran.
    await removeCreated(page, created, MARK);
    if (mediaId) {
      try {
        await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
        if ((await page.locator('body').innerText()).includes(MARK)) {
          await confirmDestructive('Remove', 'remove');
        }
      } catch {
        /* as above */
      }
    }
    await anon?.dispose();
    await context?.close();
  });

  // --- the shared helpers, bound to this spec's page -------------------------

  async function createDraft(entity: Entity, fields: Record<string, string>): Promise<string> {
    const id = await createDraftIn(page, entity, fields);
    created.push({ entity, id });
    return id;
  }
  const act = (label: string, confirm: string | RegExp) => actOn(page, label, confirm);
  const confirmDestructive = (label: string, word: string) => confirmOn(page, label, word);
  const publicStatus = (url: string) => statusOf(anon, url);
  const publicBody = (url: string) => readPublic(anon, url);

  // --- the product, in full -------------------------------------------------

  test('a new product is created as a draft and is invisible to the public', async () => {
    const id = await createDraft('products', {
      name_bn: `${MARK} পণ্য`,
      name_en: `${MARK} Product`,
      slug: PRODUCT_SLUG,
      description_bn: `${MARK} — এটি একটি পরীক্ষামূলক রেকর্ড, প্রকৃত পণ্য নয়।`,
      description_en: `${MARK} — a synthetic record created to verify the publishing workflow. Not a real product.`,
    });
    expect(id).toMatch(/^\d+$/);

    // The address of a draft must look exactly like an address never used.
    expect(await publicStatus(`/products/${PRODUCT_SLUG}`)).toBe(404);
    expect(await publicStatus(`/en/products/${PRODUCT_SLUG}`)).toBe(404);
    expect(await publicBody('/en/products')).not.toContain(MARK);
  });

  test('the draft is visible in the admin preview before it is published', async () => {
    await page.goto('/preview/en', { waitUntil: 'domcontentloaded' });
    // The preview reads drafts through the same mapping the public site uses.
    await expect(page.locator('body')).toContainText(MARK);
  });

  test('publishing puts the product on the website and in the sitemap', async () => {
    const { id } = created.find((r) => r.entity === 'products')!;
    await page.goto(`/admin/content/products/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Publish', 'On the website');

    expect(await publicStatus(`/products/${PRODUCT_SLUG}`)).toBe(200);
    expect(await publicStatus(`/en/products/${PRODUCT_SLUG}`)).toBe(200);
    const list = await publicBody('/en/products');
    expect(list).toContain(`${MARK} Product`);
    const sitemap = await publicBody('/sitemap.xml');
    expect(sitemap).toContain(`/products/${PRODUCT_SLUG}`);
    expect(sitemap).toContain(`/en/products/${PRODUCT_SLUG}`);
  });

  test('an edit to a published product stays private until it is published', async () => {
    const { id } = created.find((r) => r.entity === 'products')!;
    await page.goto(`/admin/content/products/${id}`, { waitUntil: 'domcontentloaded' });
    await page.fill('#tagline_en', `${MARK} unpublished edit`);
    // The editor says plainly that visitors are still on the published version.
    await act('Save as draft', 'saved but not published');

    const live = await publicBody(`/en/products/${PRODUCT_SLUG}`);
    expect(live).not.toContain('unpublished edit');

    await act('Publish the changes', /On the website/);
    await expect(page.locator('main')).not.toContainText('saved but not published');
    const updated = await publicBody(`/en/products/${PRODUCT_SLUG}`);
    expect(updated).toContain('unpublished edit');
  });

  test('taking the product off the website removes it from every public surface', async () => {
    const { id } = created.find((r) => r.entity === 'products')!;
    await page.goto(`/admin/content/products/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Take off the website', 'not on the website');

    expect(await publicStatus(`/products/${PRODUCT_SLUG}`)).toBe(404);
    expect(await publicStatus(`/en/products/${PRODUCT_SLUG}`)).toBe(404);
    expect(await publicBody('/en/products')).not.toContain(MARK);
    expect(await publicBody('/sitemap.xml')).not.toContain(PRODUCT_SLUG);
  });

  // --- the project and the case study, the same lifecycle in short ----------

  test('a project publishes without naming a client who gave no permission', async () => {
    const id = await createDraft('projects', {
      title_bn: `${MARK} প্রকল্প`,
      title_en: `${MARK} Project`,
      slug: PROJECT_SLUG,
      summary_bn: `${MARK} — পরীক্ষামূলক রেকর্ড।`,
      summary_en: `${MARK} — a synthetic record. Not real client work.`,
      // Recorded, with the permission switch left off, which is the default. The
      // editor requires a sector whenever a project is entered, precisely so an
      // unnamed client still has something to be identified by.
      client_name: 'Confidential Test Client',
      sector_bn: `${MARK} খাত`,
      sector_en: `${MARK} Sector`,
    });

    expect(await publicStatus(`/en/projects/${PROJECT_SLUG}`)).toBe(404);
    await page.goto(`/admin/content/projects/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Publish', 'On the website');
    expect(await publicStatus(`/en/projects/${PROJECT_SLUG}`)).toBe(200);
    expect(await publicBody('/sitemap.xml')).toContain(`/projects/${PROJECT_SLUG}`);

    // The name is stored but no permission was given, so it must not be published.
    const live = await publicBody(`/en/projects/${PROJECT_SLUG}`);
    expect(live).not.toContain('Confidential Test Client');

    await page.goto(`/admin/content/projects/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Take off the website', 'not on the website');
    expect(await publicStatus(`/en/projects/${PROJECT_SLUG}`)).toBe(404);
    expect(await publicBody('/sitemap.xml')).not.toContain(PROJECT_SLUG);
  });

  test('a case study follows the same lifecycle', async () => {
    const id = await createDraft('case-studies', {
      title_bn: `${MARK} কেস স্টাডি`,
      title_en: `${MARK} Case Study`,
      slug: CASE_SLUG,
      summary_bn: `${MARK} — পরীক্ষামূলক রেকর্ড।`,
      summary_en: `${MARK} — a synthetic record. No real client is described here.`,
    });

    await page.goto(`/admin/content/case-studies/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Publish', 'On the website');
    expect(await publicStatus(`/en/case-studies/${CASE_SLUG}`)).toBe(200);
    expect(await publicBody('/sitemap.xml')).toContain(`/case-studies/${CASE_SLUG}`);

    await page.goto(`/admin/content/case-studies/${id}`, { waitUntil: 'domcontentloaded' });
    await act('Take off the website', 'not on the website');
    expect(await publicStatus(`/en/case-studies/${CASE_SLUG}`)).toBe(404);
    expect(await publicBody('/sitemap.xml')).not.toContain(CASE_SLUG);
  });

  // --- media ---------------------------------------------------------------

  test('an image uploaded to the library is served to the owner and listed', async () => {
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await page.setInputFiles('#file', IMAGE);
    await page.fill('#title', `${MARK} swatch`);
    await page.fill('#alt_bn', `${MARK} — পরীক্ষামূলক ছবি`);
    await page.fill('#alt_en', `${MARK} — synthetic test image`);
    await page.click('button[type="submit"]:has-text("Upload")');
    await page.waitForLoadState('domcontentloaded');

    // Uploading opens the new asset, so the owner can add its description at once.
    await page.waitForURL(/\/admin\/media\/\d+/, { timeout: 30_000 });
    mediaId = page.url().match(/\/admin\/media\/(\d+)/)?.[1] ?? '';
    expect(mediaId, 'the uploaded asset has an id').not.toBe('');
    await expect(page.locator('h1')).toContainText(`${MARK} swatch`);
    // Nothing published points at it yet, and the library says so rather than guessing.
    await expect(page.locator('body')).toContainText('Not on the website');

    // And it is findable again in the library itself.
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await expect(page.locator(`a[href="/admin/media/${mediaId}"]`).first()).toContainText(`${MARK} swatch`);

    // The owner can fetch the file itself.
    const res = await page.request.get(`/api/media/${mediaId}`);
    expect(res.status()).toBe(200);
    // GP-04A-R: the upload is a PNG, but what is stored and served is WebP. Every
    // website image is re-encoded on the way in (FIX-02), so asserting the uploaded
    // type here would be asserting that the pipeline had not run.
    expect(res.headers()['content-type']).toContain('image/webp');
  });

  test('an unused media file is not public merely because its address is known', async () => {
    // Nothing published references this upload, so it is draft media.
    expect(await publicStatus(`/api/media/${mediaId}`)).toBe(404);
  });

  // --- cleanup -------------------------------------------------------------

  test('every record this spec created is removed again', async () => {
    for (const { entity, id } of created) {
      await page.goto(`/admin/content/${entity}/${id}`, { waitUntil: 'load' });
      // Guard: only delete a record carrying this spec's marker.
      await expect(page.locator('body')).toContainText(MARK);
      await confirmDestructive('Delete permanently', 'delete');
      await page.waitForURL(`**/admin/content/${entity}**`, { timeout: 30_000 });
      await expect(page.locator('body')).not.toContainText(MARK);
    }
    created.length = 0;

    await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
    await expect(page.locator('body')).toContainText(MARK);
    await confirmDestructive('Remove', 'remove');
    await page.waitForURL('**/admin/media**', { timeout: 30_000 });
    await expect(page.locator('body')).not.toContainText(`${MARK} swatch`);
    mediaId = '';
  });
});
