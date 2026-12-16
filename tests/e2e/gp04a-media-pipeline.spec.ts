import { expect, request, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { adminCookies } from './helpers/session';
import { captureProjectOnly } from './helpers/project';
import { createDraft as createDraftIn, publicStatus as statusOf, publicBody as bodyOf } from './helpers/cms';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-04A-R FIX-02 — the image pipeline, through the owner's own screens.
 *
 * The unit suite proves what `processWebsiteImage` does to a buffer. This proves the
 * parts only a running system can: that the Media Library really does store the
 * processed bytes and not the upload, that the renditions are reachable at `?w=`, that
 * a rendition is exactly as private as its asset, that a published page emits a
 * `srcset`, and that replacing an in-use published file is refused rather than
 * silently changing the live site.
 *
 * FIXTURE. Generated at runtime into the OS temp directory, not committed: the test
 * needs an image large enough to have renditions AND carrying EXIF with GPS, and
 * generating it is how the test states those two properties instead of trusting a
 * binary somebody added once. Nothing is written inside the repository.
 *
 * TEST DATA. One media asset and one product draft, both marked "GP-04A-R MEDIA". Both
 * are removed at the end. The upload lands in the local upload directory and the rows
 * in the local development database. No production database and no R2 bucket is
 * contacted: `STORAGE_PROVIDER` is unset locally, which selects local disk.
 */

const MARK = 'GP-04A-R MEDIA';
const SLUG = `gp04ar-media-${Date.now().toString(36)}`;

/**
 * Something to upload: 2000x1250, EXIF, GPS, a named device and a named author.
 *
 * The pixels are a gradient carrying fine per-pixel detail, which is what a photograph
 * looks like to an encoder. A flat or blocky synthetic image would compress so well at
 * full size that its 480 px rendition could come out *larger* — true of the fixture,
 * false of every real upload — and the size assertion below would then be measuring
 * the fixture rather than the pipeline.
 */
async function makeFixture(dir: string, name: string): Promise<string> {
  const width = 2000;
  const height = 1250;
  const px = Buffer.alloc(width * height * 3);
  let seed = 20261212;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 48) - 24;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      px[o] = Math.max(0, Math.min(255, Math.round((x / width) * 210) + 20 + rand()));
      px[o + 1] = Math.max(0, Math.min(255, Math.round((y / height) * 180) + 40 + rand()));
      px[o + 2] = Math.max(0, Math.min(255, 200 - Math.round((x / width) * 120) + rand()));
    }
  }
  const file = path.join(dir, name);
  writeFileSync(
    file,
    await sharp(px, { raw: { width, height, channels: 3 } })
      // IFD3 is libvips' GPS directory. A `GPS` key is accepted and silently dropped,
      // which would leave the fixture with no coordinates to strip.
      .withExif({
        IFD0: { Make: 'GP04ARCAM', Model: 'TESTDEVICE', Artist: 'GP04AR-PRIVATE-AUTHOR' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 45/1 0/1', GPSLongitudeRef: 'E' },
      })
      .jpeg({ quality: 92 })
      .toBuffer(),
  );
  return file;
}

// GP-06 §04.B: this spec uploads media and creates records, so it needs a disposable namespace.
test.beforeAll(async () => { await requireIsolation(() => test.skip()); });

test.describe('GP-04A-R media pipeline', () => {
  captureProjectOnly();
  test.describe.configure({ mode: 'serial', timeout: 120_000, retries: 0 });

  let context: BrowserContext;
  let page: Page;
  let anon: APIRequestContext;
  let tmp: string;
  let fixture: string;
  let mediaId = '';
  let productId = '';

  test.beforeAll(async ({ browser, baseURL }) => {
    const cookies = await adminCookies(browser, baseURL);
    context = await browser.newContext({ baseURL });
    await context.addCookies(cookies);
    page = await context.newPage();
    anon = await request.newContext({ baseURL });
    tmp = mkdtempSync(path.join(os.tmpdir(), 'gp04ar-'));
    fixture = await makeFixture(tmp, 'gp04ar-source.jpg');
  });

  test.afterAll(async () => {
    try {
      if (productId) {
        await page.goto(`/admin/content/products/${productId}`, { waitUntil: 'load' });
        if ((await page.locator('body').innerText()).includes(MARK)) {
          await destroy('Delete permanently', 'delete');
        }
      }
      if (mediaId) {
        await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
        if ((await page.locator('body').innerText()).includes(MARK)) {
          await destroy('Remove', 'remove');
        }
      }
    } catch {
      /* best effort; the removal test below is the one that asserts it */
    }
    await anon?.dispose();
    await context?.close();
  });

  const dialog = () => page.locator('[role="dialog"]');

  async function destroy(label: string, word: string): Promise<void> {
    const trigger = page.getByRole('button', { name: label, exact: true }).first();
    for (let i = 0; i < 6 && !(await dialog().isVisible()); i++) {
      await trigger.click();
      await dialog().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    }
    await expect(dialog()).toBeVisible();
    await dialog().locator('input').fill(word);
    await dialog().getByRole('button', { name: label, exact: true }).click();
    // Waiting for the dialog to go away, not for a load state: deleting runs a server
    // action and redirects to the list, and a `**/admin/media**` pattern also matches
    // the detail page we are standing on, so it would pass before anything happened.
    await expect(dialog()).toBeHidden({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
  }

  async function act(label: string, confirm: string | RegExp): Promise<void> {
    await page.click(`button[type="submit"]:has-text("${label}")`);
    await expect(page.locator('main'), `after "${label}"`).toContainText(confirm, { timeout: 30_000 });
  }

  // --- upload ---------------------------------------------------------------

  test('an uploaded JPEG is stored as processed WebP, not as the file that arrived', async () => {
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await page.setInputFiles('#file', fixture);
    await page.fill('#title', `${MARK} swatch`);
    await page.fill('#alt_bn', `${MARK} — পরীক্ষামূলক ছবি`);
    await page.fill('#alt_en', `${MARK} — synthetic test image`);
    await page.click('button[type="submit"]:has-text("Upload")');
    await page.waitForURL(/\/admin\/media\/\d+/, { timeout: 60_000 });
    mediaId = page.url().match(/\/admin\/media\/(\d+)/)?.[1] ?? '';
    expect(mediaId, 'the uploaded asset has an id').not.toBe('');

    const res = await page.request.get(`/api/media/${mediaId}`);
    expect(res.status()).toBe(200);
    // The upload was a JPEG; what is served is WebP, because it was re-encoded.
    expect(res.headers()['content-type']).toContain('image/webp');
    const bytes = Buffer.from(await res.body());
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP');
  });

  test('no EXIF, GPS, device or author survives into the delivered bytes', async () => {
    const bytes = Buffer.from(await (await page.request.get(`/api/media/${mediaId}`)).body());
    for (const needle of ['GP04ARCAM', 'TESTDEVICE', 'GP04AR-PRIVATE-AUTHOR', 'Exif', 'GPS']) {
      expect(bytes.includes(Buffer.from(needle)), `${needle} must not be served`).toBe(false);
    }
    expect(await sharp(bytes).metadata().then((m) => [m.exif, m.iptc, m.xmp].filter(Boolean))).toEqual([]);
  });

  test('the library reports the dimensions of the stored image, bounded to the maximum', async () => {
    await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
    const bytes = Buffer.from(await (await page.request.get(`/api/media/${mediaId}`)).body());
    const meta = await sharp(bytes).metadata();
    // 2000x1250 is already inside the 2400 bound, so it keeps its own size.
    expect(meta.width).toBe(2000);
    expect(meta.height).toBe(1250);
    await expect(page.locator('body')).toContainText('2000');
  });

  // --- renditions -----------------------------------------------------------

  test('a narrower rendition is reachable at ?w= and is genuinely smaller', async () => {
    const full = await page.request.get(`/api/media/${mediaId}`);
    const narrow = await page.request.get(`/api/media/${mediaId}?w=480`);
    expect(narrow.status()).toBe(200);

    const narrowBytes = Buffer.from(await narrow.body());
    const fullBytes = Buffer.from(await full.body());
    expect(narrowBytes.byteLength).toBeLessThan(fullBytes.byteLength);
    expect(await sharp(narrowBytes).metadata().then((m) => m.width)).toBe(480);
    // Distinct ETags, so a cache cannot answer one width with another's bytes.
    expect(narrow.headers()['etag']).not.toBe(full.headers()['etag']);
  });

  test('an unknown or crafted width falls back to the full image, never to another object', async () => {
    const full = Buffer.from(await (await page.request.get(`/api/media/${mediaId}`)).body());
    for (const w of ['99999', '0', '-480', '../../inquiries/x', 'abc']) {
      const res = await page.request.get(`/api/media/${mediaId}?w=${encodeURIComponent(w)}`);
      expect(res.status(), `w=${w}`).toBe(200);
      expect(Buffer.from(await res.body()).byteLength, `w=${w}`).toBe(full.byteLength);
    }
  });

  // --- privacy of an unpublished asset --------------------------------------

  test('every width of an unused asset is unreachable to a visitor', async () => {
    for (const query of ['', '?w=480', '?w=960', '?w=99999']) {
      expect(await statusOf(anon, `/api/media/${mediaId}${query}`), `width "${query}"`).toBe(404);
    }
  });

  // --- publication ----------------------------------------------------------

  test('attaching the image to a published record makes it public, with a srcset', async () => {
    productId = await createDraftIn(page, 'products', {
      name_bn: `${MARK} পণ্য`,
      name_en: `${MARK} Product`,
      slug: SLUG,
      description_bn: `${MARK} — ছবি পাইপলাইন যাচাইয়ের পরীক্ষামূলক রেকর্ড।`,
      description_en: `${MARK} — a synthetic record used to verify the image pipeline. Not a real product.`,
    });

    // Attach through the picker, the way an owner does.
    await page.goto(`/admin/content/products/${productId}`, { waitUntil: 'load' });
    const coverField = page.locator('fieldset', { hasText: 'Cover' }).first();
    await coverField.getByRole('button', { name: /Choose|Change/ }).click();
    await expect(dialog()).toBeVisible();
    await dialog().locator('input').first().fill(`${MARK} swatch`);
    await dialog().getByRole('button', { name: new RegExp(MARK) }).first().click();
    await expect(dialog()).toBeHidden();
    await act('Save as draft', /saved|updated/i);

    // Still private: a draft's images are not fetchable.
    expect(await statusOf(anon, `/api/media/${mediaId}`)).toBe(404);

    await act('Publish', /published|live/i);
    expect(await statusOf(anon, `/api/media/${mediaId}`)).toBe(200);
    expect(await statusOf(anon, `/api/media/${mediaId}?w=480`)).toBe(200);

    // The public page offers the renditions to the browser. Asserted on the extracted
    // <img> tags rather than the whole document: a development build inlines a large
    // RSC payload, and a failure against that is unreadable.
    const html = await bodyOf(anon, `/products/${SLUG}`);
    const imgs = (html.match(/<img\b[^>]*>/g) ?? []).filter((tag) => tag.includes(`/api/media/${mediaId}`));
    expect(imgs, `an <img> for media ${mediaId} is on the page`).not.toHaveLength(0);
    const withSrcset = imgs.filter((tag) => /srcset=/i.test(tag));
    expect(withSrcset, `the <img> carries a srcset: ${imgs.join(' | ')}`).not.toHaveLength(0);
    expect(withSrcset.join(' ')).toContain(`?w=480 480w`);
    expect(withSrcset.join(' ')).toMatch(/sizes=/i);
  });

  // --- replacement and publication isolation --------------------------------

  test('replacing a live file is refused, because it would bypass publishing', async () => {
    const before = Buffer.from(await (await anon.get(`/api/media/${mediaId}`)).body());

    await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
    const replacement = await makeFixture(tmp, 'gp04ar-replacement.jpg');
    await page.setInputFiles('input[name="file"]', replacement);
    await page.click('button[type="submit"]:has-text("Replace file")');
    // The refusal arrives as a redirect back to this screen. Settling here matters:
    // the next test navigates away, and a `goto` issued while that redirect is still
    // in flight is superseded by it.
    await page.waitForLoadState('networkidle');

    await expect(page.locator('body')).toContainText(/live on the website/i);
    // And the public bytes are unchanged: nothing reached a visitor.
    const after = Buffer.from(await (await anon.get(`/api/media/${mediaId}`)).body());
    expect(after.equals(before)).toBe(true);
  });

  test('once the record is off the website, the file can be replaced', async () => {
    await page.goto(`/admin/content/products/${productId}`, { waitUntil: 'load' });
    await act('Take off the website', /not on the website|draft/i);
    expect(await statusOf(anon, `/api/media/${mediaId}`)).toBe(404);

    const before = Buffer.from(await (await page.request.get(`/api/media/${mediaId}`)).body());
    await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
    await page.setInputFiles('input[name="file"]', path.join(tmp, 'gp04ar-replacement.jpg'));
    await page.click('button[type="submit"]:has-text("Replace file")');
    await page.waitForLoadState('networkidle');
    // Asserted on the confirmation, not on the absence of the refusal: the panel's own
    // explanatory copy mentions being live on the website, so "does not contain that
    // phrase" would be true only until somebody reworded the screen.
    await expect(page.locator('main')).toContainText(/has been replaced/i);

    const after = Buffer.from(await (await page.request.get(`/api/media/${mediaId}`)).body());
    expect(after.byteLength).toBeGreaterThan(0);
    // Still WebP, still stripped: the replacement went through the same pipeline.
    expect(after.subarray(8, 12).toString('latin1')).toBe('WEBP');
    for (const needle of ['GP04ARCAM', 'GP04AR-PRIVATE-AUTHOR']) {
      expect(after.includes(Buffer.from(needle))).toBe(false);
    }
    // Renditions were rebuilt for the new file.
    const narrow = await page.request.get(`/api/media/${mediaId}?w=480`);
    expect(narrow.status()).toBe(200);
    expect(await sharp(Buffer.from(await narrow.body())).metadata().then((m) => m.width)).toBe(480);
    expect(before.byteLength).toBeGreaterThan(0);
  });

  // --- refusals the owner should see ----------------------------------------

  test('an SVG is refused at upload, with a reason', async () => {
    const svg = path.join(tmp, 'gp04ar-script.svg');
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await page.setInputFiles('#file', svg);
    await page.fill('#title', `${MARK} refused`);
    await page.fill('#alt_en', `${MARK} refused`);
    await page.click('button[type="submit"]:has-text("Upload")');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('body')).toContainText(/not accepted|SVG is refused/i);
  });

  // --- cleanup --------------------------------------------------------------

  test('everything this spec created is removed again', async () => {
    await page.goto(`/admin/content/products/${productId}`, { waitUntil: 'load' });
    await expect(page.locator('body')).toContainText(MARK);
    await destroy('Delete permanently', 'delete');
    await page.waitForURL((u) => /\/admin\/content\/products\/?$/.test(u.pathname), { timeout: 30_000 });
    productId = '';

    await page.goto(`/admin/media/${mediaId}`, { waitUntil: 'load' });
    await expect(page.locator('body')).toContainText(MARK);
    await destroy('Remove', 'remove');
    await page.waitForURL((u) => /\/admin\/media\/?$/.test(u.pathname), { timeout: 30_000 });
    await expect(page.locator('body')).not.toContainText(`${MARK} swatch`);
    mediaId = '';
  });
});
