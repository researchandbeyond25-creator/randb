import { expect, test, type Browser } from '@playwright/test';
import { captureProjectOnly, isCaptureProject } from './helpers/project';
import fs from 'node:fs';
import path from 'node:path';
import { assertNoCustomerData, maskCustomerData } from './helpers/mask';
import { adminCookies } from './helpers/session';

/**
 * GP-03 — admin screenshot evidence.
 *
 * Credentials come from ADMIN_EMAIL / ADMIN_PASSWORD in the environment and are never
 * written to a log, a filename or a screenshot: the password field is masked by the
 * browser, and the login shot is taken in a clean context before anything is typed.
 *
 * The suite signs in ONCE and shares the session across every viewport. Signing in per
 * test tripped the login rate limiter (8 attempts per 10 minutes, which is a real
 * protection and not something to raise for a test's convenience) and left half the
 * captures missing.
 *
 * Every admin screen runs through maskCustomerData before it is captured, and the shot
 * is only written once assertNoCustomerData confirms nothing leaked. That applies to
 * the dashboard too, which lists recent inquiries by client name.
 */
const OUT = path.resolve(process.cwd(), process.env.GP03_OUT ?? 'docs/growth-platform/evidence/gp03-admin-after');
const EMAIL = process.env.ADMIN_EMAIL ?? '';
const PASSWORD = process.env.ADMIN_PASSWORD ?? '';
const INCLUDE_CUSTOMER = process.env.GP03_INCLUDE_CUSTOMER === '1';
/** Development previews exist only in a development build. */
const INCLUDE_DEV = process.env.GP03_EXPECT_DEV === '1';

type Shot = { name: string; url: string; customer?: boolean; devOnly?: boolean };

const SHOTS: Shot[] = [
  { name: 'dashboard', url: '/admin' },
  // GP-05: /admin/inquiries now forwards to the CRM, so the captures follow the screens.
  { name: 'leads', url: '/admin/leads', customer: true },
  { name: 'lead-detail', url: '/admin/leads/FIRST', customer: true },
  { name: 'services', url: '/admin/services' },
  { name: 'service-edit', url: '/admin/services/new' },
  { name: 'testimonials', url: '/admin/testimonials' },
  { name: 'testimonial-edit', url: '/admin/testimonials/new' },
  { name: 'faqs', url: '/admin/faqs' },
  { name: 'faq-edit', url: '/admin/faqs/new' },
  { name: 'settings', url: '/admin/settings' },
  { name: 'section-manager', url: '/admin/dev/section-manager', devOnly: true },
  { name: 'component-library', url: '/admin/dev/components', devOnly: true },
];

const VIEWPORTS = [
  { label: '360', width: 360, height: 900 },
  { label: '768', width: 768, height: 900 },
  { label: '1280', width: 1280, height: 900 },
  { label: '1920', width: 1920, height: 1080 },
];

type Cookie = Awaited<ReturnType<Awaited<ReturnType<Browser['newContext']>>['cookies']>>[number];

let sessionCookies: Cookie[] = [];

captureProjectOnly();

test.beforeAll(async ({ browser, baseURL }, testInfo) => {
  // A scope modifier skips the tests but not this hook, and signing in from a project
  // whose tests are all skipped only spends attempts against the login rate limiter.
  if (!isCaptureProject(testInfo.project.name)) return;
  if (!EMAIL || !PASSWORD) return;
  sessionCookies = await adminCookies(browser, baseURL);
});

test('login screen', async ({ browser, baseURL }) => {
  // Eight contexts, eight full-page captures. The 30s default is a budget for one
  // interaction, not for a capture sweep.
  test.setTimeout(120_000);
  fs.mkdirSync(OUT, { recursive: true });
  // A clean context: no session, so the login form is what renders.
  for (const theme of ['light', 'dark'] as const) {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.goto('/admin/login', { waitUntil: 'load' });
      await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on the login screen at ${vp.width}px`).toBeLessThanOrEqual(1);

      await page.screenshot({ path: path.join(OUT, `${theme}-${vp.label}-login.png`), fullPage: true });
      await context.close();
    }
  }
});

for (const theme of ['light', 'dark'] as const) {
  for (const vp of VIEWPORTS) {
    test(`admin ${theme} ${vp.label}px`, async ({ browser, baseURL }) => {
      // Each capture opens its own context with an explicit viewport, so running the
      // spec in the mobile project only writes the same 104 files a second time —
      // two workers racing on one output directory, for no extra coverage.
      test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
      // Thirteen screens, each navigated, masked, checked for overflow and captured
      // full-page. That is roughly 11s alone and past 30s when the suite's other
      // workers are sharing the machine, so the default timeout is the wrong budget.
      test.setTimeout(180_000);
      fs.mkdirSync(OUT, { recursive: true });

      const context = await browser.newContext({
        baseURL,
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      await context.addCookies(sessionCookies);
      const page = await context.newPage();

      /**
       * The detail shot needs a real record; skip it when the table is empty.
       *
       * The timeout is the whole point. `getAttribute` auto-waits for its element, so on a
       * database with no leads — which is every disposable namespace — the unbounded form
       * waited out the entire test and the `catch` ran far too late to mean "the table is
       * empty". Against the owner's own database the link exists and it returned at once,
       * so the fault only ever appeared under isolation, which is where this suite now runs.
       */
      await page.goto('/admin/leads', { waitUntil: 'load' });
      const firstInquiryHref = await page
        .locator('a[href^="/admin/leads/"]:not([href*="pipeline"]):not([href*="qualification"]):not([href*="follow-ups"])')
        .first()
        .getAttribute('href', { timeout: 5_000 })
        .catch(() => null);

      for (const shot of SHOTS) {
        if (shot.customer && !INCLUDE_CUSTOMER) continue;
        if (shot.devOnly && !INCLUDE_DEV) continue;
        if (shot.url.endsWith('/FIRST') && !firstInquiryHref) continue;
        const url = shot.url.endsWith('/FIRST') ? firstInquiryHref! : shot.url;

        await page.goto(url, { waitUntil: 'load' });
        await page.addStyleTag({
          content: [
            'nextjs-portal{display:none!important}',
            // A full-page capture stretches the viewport, so a sticky form action bar
            // is painted part-way down the image on top of fields it never covers in
            // a real browser. Pinning it to the end of the form makes the screenshot
            // show the layout the owner actually sees.
            '.ad-formbar{position:static!important}',
          ].join(''),
        });
        await page.waitForTimeout(300);

        expect(page.url(), `${url} should not have bounced to the login page`).not.toContain('/admin/login');

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `horizontal overflow on ${url} at ${vp.width}px`).toBeLessThanOrEqual(1);

        await maskCustomerData(page);
        const leaks = await assertNoCustomerData(page);
        expect(leaks, `unmasked customer data on ${url}`).toEqual([]);

        await page.screenshot({ path: path.join(OUT, `${theme}-${vp.label}-${shot.name}.png`), fullPage: true });
      }

      await context.close();
    });
  }
}

test('admin routes stay protected when signed out', async ({ page }) => {
  for (const url of ['/admin', '/admin/leads', '/admin/leads/follow-ups', '/admin/services', '/admin/settings']) {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded' });
    expect(res?.status(), `${url} must not 500`).toBeLessThan(500);
    expect(page.url(), `${url} must redirect to login when signed out`).toContain('/admin/login');
  }
});
