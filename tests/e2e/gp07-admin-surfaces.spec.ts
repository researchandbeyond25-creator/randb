import { expect, test, type Browser, type Page } from '@playwright/test';
import crypto from 'node:crypto';
import pg from 'pg';
import { measureContrast } from './helpers/contrast';

/**
 * GP-07.6 — the new admin surfaces, as a visitor's browser actually renders them.
 *
 * Four questions, each about something GP-07 could plausibly have broken:
 *
 *   1. Text contrast on the new screens, in both themes, measured by the same helper the
 *      rest of the panel is held to. Not a full axe ruleset, and not claimed to be one.
 *   2. Landmark and heading structure: one h1, a main landmark, and a page title.
 *   3. Narrow-viewport behaviour: no horizontal overflow at 390 px, which is how a table
 *      added without care breaks a phone.
 *   4. A warmed server-timing measurement for the report screens — recorded as local
 *      development numbers, which say nothing about production.
 *
 * Isolated runner only; otherwise skipped structurally.
 */

const DB = process.env.DATABASE_URL ?? '';
const SECRET = process.env.SESSION_SECRET ?? '';
const ISOLATED = /search_path(%3D|=)zz_e2e_/.test(DB) && Boolean(SECRET);

const SCREENS = [
  '/admin/reports',
  '/admin/reports/leads',
  '/admin/reports/acquisition',
  '/admin/reports/team',
  '/admin/reports/operations',
  '/admin/seo',
  '/admin/seo/defaults',
  '/admin/seo/pages',
  '/admin/seo/redirects',
  '/admin/seo/diagnostics',
  '/admin/communication',
  '/admin/communication/templates',
  '/admin/communication/diagnostics',
  '/admin/notifications',
  '/admin/access/users',
  '/admin/access/users/new',
  '/admin/access/roles',
  '/admin/access/roles/new',
  '/admin/security',
  '/admin/security/audit',
  '/admin/not-permitted',
];

let cookieValue = '';

test.describe.configure({ mode: 'serial' });

test.describe('GP-07 admin surfaces', () => {
  test.skip(!ISOLATED, 'needs the isolated runner: a disposable namespace and SESSION_SECRET');

  test.beforeAll(async () => {
    const client = new pg.Client({ connectionString: DB });
    await client.connect();
    const { rows } = await client.query<{ id: number; password_hash: string; session_epoch: number }>(
      'SELECT id, password_hash, session_epoch FROM admins WHERE is_active ORDER BY id LIMIT 1',
    );
    await client.end();
    const sign = (data: string) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        aid: Number(rows[0].id),
        exp: Date.now() + 3_600_000,
        version: sign(`password-version:${rows[0].password_hash}`),
        epoch: Number(rows[0].session_epoch ?? 0),
      }),
    ).toString('base64url');
    cookieValue = `${payload}.${sign(payload)}`;
  });

  const signedIn = async (
    browser: Browser,
    baseURL: string | undefined,
    options: { theme?: 'light' | 'dark'; viewport?: { width: number; height: number } } = {},
  ): Promise<{ page: Page; close: () => Promise<void> }> => {
    const context = await browser.newContext({
      baseURL,
      viewport: options.viewport ?? { width: 1440, height: 900 },
      colorScheme: options.theme === 'dark' ? 'dark' : 'light',
    });
    const domain = new URL(baseURL ?? 'http://127.0.0.1').hostname;
    await context.addCookies([{ name: 'rb_admin_session', value: cookieValue, domain, path: '/' }]);
    if (options.theme) {
      await context.addInitScript((theme) => {
        try {
          window.localStorage.setItem('rb-theme', theme as string);
        } catch {
          /* storage unavailable */
        }
      }, options.theme);
    }
    const page = await context.newPage();
    return { page, close: () => context.close() };
  };

  for (const theme of ['light', 'dark'] as const) {
    test(`text contrast on every new screen — ${theme}`, async ({ browser, baseURL }) => {
      test.setTimeout(180_000);
      const { page, close } = await signedIn(browser, baseURL, { theme });
      const failures: string[] = [];
      let measured = 0;
      try {
        for (const screen of SCREENS) {
          const response = await page.goto(screen, { waitUntil: 'domcontentloaded' });
          expect(response?.status(), `${screen} did not render`).toBe(200);
          const result = await measureContrast(page);
          measured += result.measured;
          for (const finding of result.failures) {
            failures.push(`${screen} ${finding.selector} ${finding.ratio.toFixed(2)}:1 (needs ${finding.required}) “${finding.text.slice(0, 40)}”`);
          }
        }
      } finally {
        await close();
      }
      expect(measured, 'nothing was measured').toBeGreaterThan(100);
      expect(failures, failures.join('\n')).toEqual([]);
    });
  }

  test('each new screen has one h1, a main landmark and a title', async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    const { page, close } = await signedIn(browser, baseURL);
    const problems: string[] = [];
    try {
      for (const screen of SCREENS) {
        await page.goto(screen, { waitUntil: 'domcontentloaded' });
        const h1 = await page.locator('h1').count();
        const main = await page.locator('main').count();
        const title = await page.title();
        if (h1 !== 1) problems.push(`${screen}: ${h1} h1 elements`);
        if (main !== 1) problems.push(`${screen}: ${main} main landmarks`);
        if (!title.trim()) problems.push(`${screen}: empty title`);
      }
    } finally {
      await close();
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('no horizontal overflow at 390 px', async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    const { page, close } = await signedIn(browser, baseURL, { viewport: { width: 390, height: 844 } });
    const overflowing: string[] = [];
    try {
      for (const screen of SCREENS) {
        await page.goto(screen, { waitUntil: 'domcontentloaded' });
        const overflow = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        // One pixel of slack for sub-pixel layout rounding.
        if (overflow.scroll > overflow.client + 1) {
          overflowing.push(`${screen}: ${overflow.scroll}px in a ${overflow.client}px viewport`);
        }
      }
    } finally {
      await close();
    }
    expect(overflowing, overflowing.join('\n')).toEqual([]);
  });

  test('warm response timings for the report screens, recorded not asserted hard', async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    const { page, close } = await signedIn(browser, baseURL);
    const timings: string[] = [];
    try {
      for (const screen of SCREENS.slice(0, 5)) {
        await page.goto(screen, { waitUntil: 'domcontentloaded' }); // compile
        const started = Date.now();
        const response = await page.goto(screen, { waitUntil: 'domcontentloaded' });
        const elapsed = Date.now() - started;
        expect(response?.status()).toBe(200);
        timings.push(`${screen} ${elapsed}ms`);
        // A development server with a cold Turbopack cache is not a performance
        // measurement; this bound only catches a report that has become pathological.
        expect(elapsed, `${screen} took ${elapsed}ms on a warm dev server`).toBeLessThan(15_000);
      }
    } finally {
      await close();
    }
    console.log(`warm dev timings: ${timings.join(', ')}`);
  });
});
