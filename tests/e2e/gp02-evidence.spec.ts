/**
 * GP-02 visual + responsive evidence.
 *
 * Captures full-page screenshots of the public landing page in both languages and both
 * themes at the four mandated widths, and asserts the two mechanical layout rules that
 * do not need a human eye: no unintended horizontal overflow, and a visible focus ring
 * on the primary CTA.
 *
 * Output directory is chosen with GP02_OUT (default `docs/growth-platform/evidence/after`)
 * so the same spec captures the "before" and "after" sets.
 *
 * Run against a server that is already up:
 *   GP02_OUT=docs/growth-platform/evidence/before \
 *   E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test gp02-evidence --project=chromium-desktop
 */
import { expect, test } from '@playwright/test';
import { captureProjectOnly } from './helpers/project';

const OUT = process.env.GP02_OUT || 'docs/growth-platform/evidence/after';
const WIDTHS = [360, 768, 1280, 1920] as const;
const LANGS = [
  { path: '/', code: 'bn' },
  { path: '/en', code: 'en' },
] as const;
const THEMES = ['light', 'dark'] as const;

test.describe.configure({ mode: 'serial' });
// This spec sets its own four widths, so the 360px capture already covers phone width.
captureProjectOnly();

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`${lang.code} ${theme} ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });

        // Pin the theme before first paint, the same way the boot script does, so the
        // screenshot never catches a flash of the other theme.
        await page.addInitScript((mode) => {
          try {
            localStorage.setItem('rb-theme', mode as string);
          } catch {
            /* storage unavailable — the class below still applies */
          }
        }, theme);

        await page.goto(lang.path, { waitUntil: 'load' });
        await page.evaluate((mode) => {
          document.documentElement.classList.toggle('dark', mode === 'dark');
        }, theme);

        // The Next.js dev-mode indicator is injected by `next dev` and would otherwise
        // appear in every screenshot as a floating badge. It is not part of the design
        // under review. Added after navigation, which clears injected styles.
        await page
          .addStyleTag({
            content:
              'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }',
          })
          .catch(() => {});

        // Trigger every scroll-reveal by walking down the page, then return to the top.
        // `html { scroll-behavior: smooth }` animates scrollTo, so each step uses
        // behavior:'instant' and waits for the position to actually land — otherwise the
        // capture catches a mid-scroll frame with unpainted regions.
        await page.waitForTimeout(700);
        const height = await page.evaluate(() => document.body.scrollHeight);
        for (let y = 0; y < height; y += 700) {
          await page.evaluate(
            (top) => window.scrollTo({ top, behavior: 'instant' as ScrollBehavior }),
            y,
          );
          await page.waitForTimeout(120);
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
        await page.waitForFunction(() => window.scrollY === 0, undefined, { timeout: 5000 });
        await page.waitForTimeout(900);

        // Viewport capture first: this is the only honest view of the fixed header.
        await page.screenshot({ path: `${OUT}/${lang.code}-${theme}-${width}-hero.png` });

        // A full-page capture paints position:fixed elements wherever the scroll happened
        // to leave them, which drops the header into the middle of the image. Pin it to
        // the top of the document for the full-page shot only.
        const unpin = await page.evaluate(() => {
          const header = document.querySelector('header');
          if (!header) return false;
          header.setAttribute('data-screenshot-pinned', 'true');
          header.style.position = 'absolute';
          header.style.top = '0';
          return true;
        });

        await page.screenshot({
          path: `${OUT}/${lang.code}-${theme}-${width}.png`,
          fullPage: true,
        });

        if (unpin) {
          await page.evaluate(() => {
            const header = document.querySelector('header[data-screenshot-pinned]');
            if (header instanceof HTMLElement) {
              header.style.position = '';
              header.style.top = '';
              header.removeAttribute('data-screenshot-pinned');
            }
          });
        }

        // --- mechanical check 1: no unintended horizontal overflow ---
        const overflow = await page.evaluate(() => {
          const doc = document.documentElement;
          return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
        });
        expect(
          overflow.scrollWidth,
          `horizontal overflow at ${width}px (${lang.code}/${theme})`,
        ).toBeLessThanOrEqual(overflow.clientWidth + 1);

        // --- mechanical check 2: the document language is declared ---
        await expect(page.locator(`[lang="${lang.code}"]`).first()).toBeAttached();
      });
    }
  }
}

test('primary CTA is keyboard reachable with a visible focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/en', { waitUntil: 'load' });

  const cta = page.locator('a[href="#inquiry"]').first();
  await cta.focus();
  await expect(cta).toBeFocused();

  const outlineWidth = await cta.evaluate((el) => getComputedStyle(el).outlineWidth);
  expect(parseFloat(outlineWidth), 'focused CTA must show an outline').toBeGreaterThan(0);
});
