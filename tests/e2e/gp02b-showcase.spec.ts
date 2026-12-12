import { expect, test } from '@playwright/test';
import { captureProjectOnly, showcaseRequired } from './helpers/project';
import fs from 'node:fs';
import path from 'node:path';

/**
 * GP-02B — evidence for the isolated showcase preview.
 *
 * The preview is development-only (it 404s in production), so this spec must run
 * against a dev server. Point it with E2E_BASE_URL.
 *
 * It also asserts the containment rules the brief requires: the preview is noindex,
 * carries its synthetic-content banner, and the real homepage served by the same
 * origin contains none of the fixture content.
 */
const OUT = path.resolve(process.cwd(), process.env.GP02_OUT ?? 'docs/growth-platform/evidence/gp02b-showcase');

const LANGS = ['en', 'bn'] as const;
const THEMES = ['light', 'dark'] as const;
const WIDTHS = [360, 1280] as const;

test.describe('showcase preview', () => {
  showcaseRequired();
  // Captures only. The containment assertions further down still run in both projects.
  test.describe('captures', () => {
    captureProjectOnly();

    for (const lang of LANGS) {
      for (const theme of THEMES) {
        for (const width of WIDTHS) {
          test(`${lang} ${theme} ${width}px`, async ({ page }) => {
            fs.mkdirSync(OUT, { recursive: true });
            await page.setViewportSize({ width, height: 900 });
            await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
            await page.goto(`/dev/showcase?lang=${lang}&state=populated`, { waitUntil: 'load' });
            await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });

            // Every proposed section type must be present in the populated state.
            for (const key of ['products', 'projects', 'case-studies', 'industries', 'insights', 'why-us', 'final-cta']) {
              await expect(page.locator(`[data-section="${key}"]`)).toHaveCount(1);
            }

            // Nothing may overflow the viewport horizontally.
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

            await page.evaluate(async () => {
              for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
                window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
                await new Promise((r) => setTimeout(r, 90));
              }
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            });
            await page.waitForFunction(() => window.scrollY === 0);
            await page.waitForTimeout(400);

            await page.screenshot({ path: path.join(OUT, `${lang}-${theme}-${width}.png`), fullPage: true });
          });
        }
      }
    }
  });

  test('each preview state renders the sections it should', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.goto('/dev/showcase?lang=en&state=single', { waitUntil: 'load' });
    // A single record must not collapse a grid or hide the section.
    await expect(page.locator('[data-section="products"]')).toHaveCount(1);
    await expect(page.locator('[data-section="projects"]')).toHaveCount(1);

    await page.goto('/dev/showcase?lang=en&state=empty', { waitUntil: 'load' });
    // Nothing published: every record-backed section must disappear completely.
    for (const key of ['products', 'projects', 'case-studies', 'industries', 'insights', 'why-us', 'final-cta']) {
      await expect(page.locator(`[data-section="${key}"]`)).toHaveCount(0);
    }
  });

  test('preview is noindex and clearly labelled', async ({ page }) => {
    await page.goto('/dev/showcase?lang=en', { waitUntil: 'load' });
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).toContain('noindex');
    await expect(page.getByText('DEVELOPMENT PREVIEW — SYNTHETIC CONTENT')).toBeVisible();
  });

  test('no synthetic content leaks onto the real homepage', async ({ page }) => {
    for (const path of ['/', '/en']) {
      await page.goto(path, { waitUntil: 'load' });
      const html = await page.content();
      for (const marker of ['[Sample]', '[নমুনা]', 'SYNTHETIC', 'sample-survey-platform', 'not a real screenshot']) {
        expect(html, `${marker} must not appear on ${path}`).not.toContain(marker);
      }
      // Record-backed sections have no published data, so none may render.
      for (const key of ['products', 'projects', 'case-studies', 'industries', 'insights']) {
        await expect(page.locator(`[data-section="${key}"]`)).toHaveCount(0);
      }
    }
  });
});
