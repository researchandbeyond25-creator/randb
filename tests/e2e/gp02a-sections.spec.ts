import { expect, test } from '@playwright/test';
import { captureProjectOnly } from './helpers/project';
import fs from 'node:fs';
import path from 'node:path';

/**
 * GP-02A section evidence. Captures the named surfaces from the brief
 * (hero, services, how we work, consultation, footer) so before/after
 * pairs can be compared section by section rather than only full page.
 *
 * Output directory is supplied by GP02_OUT so the same spec captures the
 * pre-redesign baseline and the redesigned build under identical conditions.
 */
const OUT = path.resolve(process.cwd(), process.env.GP02_OUT ?? 'docs/growth-platform/evidence/sections');

const SECTIONS: Array<{ name: string; selector: string }> = [
  // GP-02B wraps every homepage section in a `display:contents` div carrying its
  // registry key, so the hero is no longer a direct child of <main>. Target its own
  // stable id instead of its position in the tree.
  { name: 'hero', selector: '#top' },
  { name: 'services', selector: '#services' },
  { name: 'process', selector: '#process' },
  { name: 'consultation', selector: '#inquiry' },
  { name: 'footer', selector: 'footer' },
];

// Bangla is the default locale and is served at '/'; English lives under '/en'.
const LANGS = [
  { code: 'bn', path: '/' },
  { code: 'en', path: '/en' },
] as const;

captureProjectOnly();

for (const lang of LANGS) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${lang.code} ${theme} sections`, async ({ page }) => {
      fs.mkdirSync(OUT, { recursive: true });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto(lang.path, { waitUntil: 'load' });
      // Dev overlay and the fixed header would both paint over element shots.
      await page.addStyleTag({ content: 'nextjs-portal{display:none!important}header{position:absolute!important}' });
      await page.waitForTimeout(700);

      for (const { name, selector } of SECTIONS) {
        const el = page.locator(selector).first();
        await expect(el).toBeVisible();
        await el.scrollIntoViewIfNeeded();
        await page.waitForTimeout(350);
        await el.screenshot({ path: path.join(OUT, `${lang.code}-${theme}-${name}.png`) });
      }
    });
  }
}
