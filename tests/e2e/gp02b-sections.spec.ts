import { expect, test } from '@playwright/test';
import { captureProjectOnly, showcaseRequired } from './helpers/project';
import fs from 'node:fs';
import path from 'node:path';

/** GP-02B — per-section captures of the new business sections, from the preview. */
const OUT = path.resolve(process.cwd(), process.env.GP02_OUT ?? 'docs/growth-platform/evidence/gp02b-sections');

const SECTIONS = ['capabilities', 'products', 'projects', 'case-studies', 'industries', 'technology', 'why-us', 'insights', 'final-cta'];

captureProjectOnly();
showcaseRequired();

for (const lang of ['en', 'bn'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${lang} ${theme} business sections`, async ({ page }) => {
      fs.mkdirSync(OUT, { recursive: true });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto(`/dev/showcase?lang=${lang}&state=populated`, { waitUntil: 'load' });
      await page.addStyleTag({ content: 'nextjs-portal{display:none!important}header{position:absolute!important}' });
      await page.waitForTimeout(800);

      for (const key of SECTIONS) {
        const el = page.locator(`[data-section="${key}"] > *`).first();
        await expect(el).toBeVisible();
        await el.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await el.screenshot({ path: path.join(OUT, `${lang}-${theme}-${key}.png`) });
      }
    });
  }
}
