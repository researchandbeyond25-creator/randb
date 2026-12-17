import { expect, test } from '@playwright/test';
import { measureContrast } from './helpers/contrast';

/**
 * GP-06.1 — the consent interface, measured rather than asserted by eye.
 *
 * Three things are checked: that every control can be reached and operated from the keyboard,
 * that the dialog behaves as a dialog (focus trapped, Escape closes, focus returns), and that
 * the rendered text of the banner and the dialog meets WCAG AA contrast in both themes and
 * both languages.
 *
 * This spec **records no decision**: it opens, inspects and closes. Nothing is saved, so it is
 * safe against the owner's own development database and needs no disposable namespace. The
 * moment a check here starts saving a decision, it needs `requireIsolation` like the gate does.
 *
 * Stated limitation, the same one GP-02 states: this measures text contrast, not a full axe
 * ruleset, and no claim of full WCAG conformance follows from it.
 */

/**
 * The banner's accessible name is the localized `consent.region` string, so a single
 * English name cannot find it on the Bangla site. Taking the name per language is the point
 * of running this spec in both: an accessible name that exists only in one language is
 * exactly the kind of defect a bilingual keyboard check should catch.
 */
const BANNER_NAME = { bn: 'কুকি সংক্রান্ত পছন্দ', en: 'Cookie preferences' } as const;
const LANGS = [
  { path: '/', code: 'bn' },
  { path: '/en', code: 'en' },
] as const;

test.describe('GP-06 consent interface', () => {
  test.describe.configure({ timeout: 90_000 });

  /**
   * Compile both language roots once, outside any test's budget.
   *
   * The banner is client-rendered after it asks the server for the current decision, so on a
   * cold development server the first navigation pays for compiling the route *and* waits
   * for that round trip inside a five-second visibility budget. That is a cold-start cost,
   * not a defect, and the fix the project already uses for it is to warm the route here
   * rather than to raise the timeout and lose the signal.
   */
  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    for (const lang of LANGS) await page.goto(lang.path, { waitUntil: 'domcontentloaded' });
    await context.close();
  });

  for (const lang of LANGS) {
    test(`keyboard and focus — ${lang.code}`, async ({ page }) => {
      await page.goto(lang.path);
      const banner = page.getByRole('region', { name: BANNER_NAME[lang.code] });
      await expect(banner).toBeVisible();

      // All three controls are reachable, and all three are real buttons.
      const buttons = banner.getByRole('button');
      await expect(buttons).toHaveCount(3);
      for (let i = 0; i < 3; i += 1) {
        await buttons.nth(i).focus();
        await expect(buttons.nth(i)).toBeFocused();
      }

      // The third control opens the dialog, from the keyboard.
      await buttons.nth(2).focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute('aria-modal', 'true');

      // Both optional categories start unchecked. This is the manipulation check: a
      // pre-ticked box is a decision the visitor did not make.
      const boxes = dialog.getByRole('checkbox');
      await expect(boxes).toHaveCount(2);
      await expect(boxes.nth(0)).not.toBeChecked();
      await expect(boxes.nth(1)).not.toBeChecked();

      // Focus stays inside the dialog: tabbing through more controls than it holds must
      // never land on the page behind it.
      const inside = await dialog.locator('a[href], button:not([disabled]), input:not([disabled])').count();
      for (let i = 0; i < inside + 2; i += 1) await page.keyboard.press('Tab');
      await expect(dialog.locator(':focus')).toHaveCount(1);

      // Escape closes it and returns focus to the control that opened it.
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(buttons.nth(2)).toBeFocused();

      // And the banner is still there, unanswered — closing the dialog is not a decision.
      await expect(banner).toBeVisible();
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`contrast AA — consent ${lang.code} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.addInitScript((mode) => {
          try {
            localStorage.setItem('rb-theme', mode as string);
          } catch {
            /* ignore */
          }
        }, theme);
        await page.goto(lang.path, { waitUntil: 'load' });
        await page.evaluate((mode) => {
          document.documentElement.classList.toggle('dark', mode === 'dark');
        }, theme);

        const banner = page.getByRole('region', { name: BANNER_NAME[lang.code] });
        await expect(banner).toBeVisible();
        // Open the dialog too, so its text is measured in the same pass.
        await banner.getByRole('button').nth(2).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.waitForTimeout(400);

        const { measured, failures } = await measureContrast(page);
        for (const f of failures) {
          console.log(`  FAIL ${f.ratio}:1 (needs ${f.required}) ${f.selector} ${f.fontSize}px — "${f.text}" ${f.fg} on ${f.bg}`);
        }
        expect(measured, 'measured a meaningful number of text nodes').toBeGreaterThan(10);
        expect(failures, `${failures.length} text nodes below WCAG AA`).toEqual([]);
      });
    }
  }
});
