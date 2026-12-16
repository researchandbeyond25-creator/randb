import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { adminCookies } from './helpers/session';
import { captureProjectOnly } from './helpers/project';
import { createDraft as createDraftIn } from './helpers/cms';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-04A-R FIX-03 — the type-to-confirm delete dialog, on whichever build is running.
 *
 * The reported defect was that the dialog did not open on the Next.js development
 * server while working on a production build. The shared `confirmDestructive` helper
 * papers over that class of problem by clicking up to six times, which is right for a
 * spec whose subject is something else — but it means no existing test can fail if the
 * dialog stops responding to the first click. This spec deliberately clicks ONCE, so a
 * regression surfaces as a failure here rather than as a slow test elsewhere.
 *
 * Run it against both builds; the subject is the base URL it is given:
 *   E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test gp04a-delete-dialog   (dev)
 *   E2E_BASE_URL=http://127.0.0.1:3200 npx playwright test gp04a-delete-dialog   (prod)
 *
 * TEST DATA. One disposable product draft per run, named and slugged "GP-04A-R TEST".
 * It is never published, so it is never visible to the public, and the final test
 * deletes it through the dialog under test. Nothing else is touched: no record this
 * spec did not create is ever opened, and the database is the local development one.
 */

const MARK = 'GP-04A-R TEST';
const SLUG = `gp04ar-test-dialog-${Date.now().toString(36)}`;

// GP-06 §04.B: this spec creates a record and deletes it, so it needs a disposable namespace.
test.beforeAll(async () => { await requireIsolation(() => test.skip()); });

test.describe('GP-04A-R FIX-03 destructive confirmation', () => {
  captureProjectOnly();
  // Serial: the record created by the first test is the subject of the rest.
  test.describe.configure({ mode: 'serial', timeout: 90_000, retries: 0 });

  let context: BrowserContext;
  let page: Page;
  let recordId = '';

  const recordUrl = () => `/admin/content/products/${recordId}`;
  const dialog = () => page.locator('[role="dialog"]');
  const trigger = () => page.getByRole('button', { name: 'Delete permanently', exact: true }).first();

  test.beforeAll(async ({ browser, baseURL }) => {
    const cookies = await adminCookies(browser, baseURL);
    context = await browser.newContext({ baseURL });
    await context.addCookies(cookies);
    page = await context.newPage();
  });

  test.afterAll(async () => {
    // Best effort, for the path where the deletion test never ran.
    if (recordId) {
      try {
        await page.goto(recordUrl(), { waitUntil: 'load' });
        if ((await page.locator('body').innerText()).includes(MARK)) {
          for (let i = 0; i < 6 && !(await dialog().isVisible()); i++) {
            await trigger().click();
            await dialog().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
          }
          if (await dialog().isVisible()) {
            await dialog().locator('input').fill('delete');
            await dialog().getByRole('button', { name: 'Delete permanently', exact: true }).click();
          }
        }
      } catch {
        /* already gone, or the panel is unreachable; the report says which */
      }
    }
    await context?.close();
  });

  test('a disposable draft exists to delete', async () => {
    recordId = await createDraftIn(page, 'products', {
      name_bn: `${MARK} পণ্য`,
      name_en: `${MARK} Product`,
      slug: SLUG,
      description_bn: `${MARK} — ডিলিট ডায়ালগ যাচাইয়ের জন্য তৈরি পরীক্ষামূলক রেকর্ড।`,
      description_en: `${MARK} — a synthetic draft created only to verify the delete confirmation dialog.`,
    });
    expect(recordId).toMatch(/^\d+$/);
  });

  test('the dialog opens on the first click', async () => {
    await page.goto(recordUrl(), { waitUntil: 'load' });
    await expect(trigger()).toBeVisible();
    await expect(dialog()).toBeHidden();

    // One click, as a person makes. No retry loop: that is the regression guard.
    await trigger().click();
    await expect(dialog(), 'the dialog opens on a single click').toBeVisible({ timeout: 10_000 });
    await expect(dialog()).toContainText(/type/i);
  });

  test('the confirm button stays disabled until the word is typed exactly', async () => {
    const confirm = dialog().getByRole('button', { name: 'Delete permanently', exact: true });
    await expect(confirm).toBeDisabled();

    await dialog().locator('input').fill('Delete');
    await expect(confirm, 'the wrong case must not enable it').toBeDisabled();

    await dialog().locator('input').fill('del');
    await expect(confirm, 'a prefix must not enable it').toBeDisabled();

    await dialog().locator('input').fill('delete');
    await expect(confirm).toBeEnabled();
  });

  test('Escape cancels and returns focus to the button that opened it', async () => {
    await page.keyboard.press('Escape');
    await expect(dialog()).toBeHidden();
    await expect(trigger()).toBeFocused();
  });

  test('focus is trapped inside the dialog while it is open', async () => {
    await trigger().click();
    await expect(dialog()).toBeVisible();

    const insideDialog = async () =>
      page.evaluate(() => {
        const panel = document.querySelector('[role="dialog"]');
        return Boolean(panel && document.activeElement && panel.contains(document.activeElement));
      });

    // Enough tabs to have left any three-control dialog had the trap not held.
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await insideDialog(), `focus stayed inside after ${i + 1} tabs`).toBe(true);
    }
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await insideDialog(), `focus stayed inside after ${i + 1} back-tabs`).toBe(true);
    }
  });

  test('Cancel closes the dialog and the record is still there', async () => {
    await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog()).toBeHidden();

    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('main')).toContainText(MARK);
    expect(page.url()).toContain(`/products/${recordId}`);
  });

  test('a confirmed deletion removes the record', async () => {
    await trigger().click();
    await expect(dialog()).toBeVisible();
    await dialog().locator('input').fill('delete');
    await dialog().getByRole('button', { name: 'Delete permanently', exact: true }).click();

    // The panel returns to the list, which no longer carries the record.
    await page.waitForURL(/\/admin\/content\/products(\?|$)/, { timeout: 30_000 });
    await expect(page.locator('main')).not.toContainText(MARK);

    // And the record's own page is gone.
    const response = await page.goto(recordUrl(), { waitUntil: 'load' });
    expect(response?.status()).toBe(404);
    recordId = '';
  });
});
