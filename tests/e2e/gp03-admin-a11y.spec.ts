import { expect, test, type Browser, type Page } from '@playwright/test';
import { measureContrast } from './helpers/contrast';
import { adminCookies, ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers/session';

/**
 * GP-03 — accessibility and interaction checks for the admin panel.
 *
 * Four things are measured here, each because it is something the redesign could
 * plausibly have broken:
 *
 *   1. Text contrast on every admin screen, in both themes, using the same measurement
 *      the public site is held to (tests/e2e/helpers/contrast.ts).
 *   2. Keyboard reachability of the shell: tabbing from the top of the page reaches the
 *      navigation and the main controls, and every focused element has a visible ring.
 *   3. Dialog focus management: focus enters the dialog, Tab stays inside it, Escape
 *      closes it, and focus returns to the trigger.
 *   4. The reduced-motion rule actually applies inside the admin.
 *
 * This is not a full axe ruleset and is not claimed to be one. It covers text contrast,
 * focus behaviour, landmark and heading structure, and accessible names on icon-only
 * controls — the specific things this redesign introduced.
 */

const EMAIL = ADMIN_EMAIL;
const PASSWORD = ADMIN_PASSWORD;
const INCLUDE_DEV = process.env.GP03_EXPECT_DEV === '1';

// GP-05 replaced /admin/inquiries with the CRM, so the contrast and keyboard checks now
// cover the screens that exist. The redirect itself is covered in gp05-crm-workflow.
const SCREENS = [
  '/admin',
  '/admin/leads',
  '/admin/leads/pipeline',
  '/admin/leads/qualification',
  '/admin/leads/follow-ups',
  '/admin/marketing/attribution',
  '/admin/marketing/campaigns',
  '/admin/services',
  '/admin/services/new',
  '/admin/testimonials',
  '/admin/testimonials/new',
  '/admin/faqs',
  '/admin/faqs/new',
  '/admin/settings',
];

type Cookie = Awaited<ReturnType<Awaited<ReturnType<Browser['newContext']>>['cookies']>>[number];
let sessionCookies: Cookie[] = [];

test.beforeAll(async ({ browser, baseURL }) => {
  if (!EMAIL || !PASSWORD) return;
  sessionCookies = await adminCookies(browser, baseURL);

  // Compile every screen once, here, so the measurement below pays for contrast and not for
  // the dev server's first-hit compilation. Sixteen cold screens inside one 30 s test is a
  // race the test loses on a cold server, reported as a test timeout; warming is the fix
  // rather than a larger budget, which would only hide a real slowdown later.
  test.setTimeout(240_000);
  const warm = await browser.newContext({ baseURL });
  try {
    await warm.addCookies(sessionCookies);
    const page = await warm.newPage();
    for (const url of INCLUDE_DEV ? [...SCREENS, '/admin/dev/section-manager', '/admin/dev/components'] : SCREENS) {
      await page.goto(url, { waitUntil: 'load' });
    }
  } finally {
    await warm.close();
  }
});

async function signedIn(
  browser: Browser,
  baseURL: string | undefined,
  theme: 'light' | 'dark',
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
    colorScheme: theme,
    reducedMotion: 'reduce',
  });
  await context.addCookies(sessionCookies);
  const page = await context.newPage();
  return { page, close: () => context.close() };
}

for (const theme of ['light', 'dark'] as const) {
  test(`admin text contrast AA (${theme})`, async ({ browser, baseURL }) => {
    test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
    const { page, close } = await signedIn(browser, baseURL, theme);

    const screens = INCLUDE_DEV
      ? [...SCREENS, '/admin/dev/section-manager', '/admin/dev/components']
      : SCREENS;

    const allFailures: string[] = [];
    let totalMeasured = 0;

    for (const url of screens) {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(250);
      const result = await measureContrast(page);
      totalMeasured += result.measured;
      for (const failure of result.failures) {
        allFailures.push(
          `${url} — <${failure.selector}> "${failure.text}" ${failure.ratio}:1 (needs ${failure.required}:1, ${failure.fg} on ${failure.bg})`,
        );
      }
    }

    console.log(`[contrast/${theme}] measured ${totalMeasured} text nodes across ${screens.length} screens`);
    expect(allFailures, allFailures.join('\n')).toEqual([]);
    await close();
  });
}

test('the login screen passes AA in both themes', async ({ browser, baseURL }) => {
  for (const theme of ['light', 'dark'] as const) {
    const context = await browser.newContext({ baseURL, colorScheme: theme, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/admin/login', { waitUntil: 'load' });
    const result = await measureContrast(page);
    const failures = result.failures.map((f) => `${theme} <${f.selector}> "${f.text}" ${f.ratio}:1`);
    expect(failures, failures.join('\n')).toEqual([]);
    await context.close();
  }
});

test('the shell is reachable and operable by keyboard', async ({ browser, baseURL }) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await signedIn(browser, baseURL, 'light');
  await page.goto('/admin', { waitUntil: 'load' });

  // Walk forward from the document start and collect what receives focus.
  const reached: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      // The Next.js development overlay injects its own focusable root. It is not
      // part of the application and does not exist in a production build.
      if (el.tagName.toLowerCase() === 'nextjs-portal') return { skip: true } as never;
      const style = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
        href: el.getAttribute('href'),
        // A visible indicator is an outline or a box-shadow ring.
        hasRing: style.outlineStyle !== 'none' || style.boxShadow !== 'none',
      };
    });
    if (!info) break;
    if ((info as { skip?: boolean }).skip) continue;
    reached.push(`${info.tag}:${info.href ?? info.name}`);
    expect(info.hasRing, `focused ${info.tag} "${info.name}" has no visible focus indicator`).toBe(true);
  }

  // The sidebar's own links and the top bar's controls must both be in the tab order.
  expect(reached.some((r) => r.includes('/admin/services')), `services link not reachable: ${reached.join(', ')}`)
    .toBe(true);
  expect(reached.some((r) => r.toLowerCase().includes('sidebar') || r.toLowerCase().includes('navigation')))
    .toBe(true);

  // Every icon-only control carries an accessible name.
  const unnamed = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button, a'))
      .filter((el) => {
        const text = (el.textContent || '').trim();
        const label = el.getAttribute('aria-label') || el.getAttribute('title');
        const hidden = el.getAttribute('aria-hidden') === 'true' || (el as HTMLElement).offsetParent === null;
        return !hidden && text.length === 0 && !label;
      })
      .map((el) => el.outerHTML.slice(0, 90)),
  );
  expect(unnamed, `controls without an accessible name:\n${unnamed.join('\n')}`).toEqual([]);

  await close();
});

test('one main landmark and one h1 per admin screen', async ({ browser, baseURL }) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await signedIn(browser, baseURL, 'light');

  for (const url of SCREENS) {
    await page.goto(url, { waitUntil: 'load' });
    const structure = await page.evaluate(() => ({
      mains: document.querySelectorAll('main').length,
      h1s: Array.from(document.querySelectorAll('h1')).map((h) => (h.textContent || '').trim()),
      navs: document.querySelectorAll('nav[aria-label]').length,
      unlabelledNavs: document.querySelectorAll('nav:not([aria-label]):not([aria-labelledby])').length,
    }));
    expect(structure.mains, `${url} should have exactly one <main>`).toBe(1);
    expect(structure.h1s.length, `${url} should have exactly one <h1>, found ${structure.h1s.join(' | ')}`).toBe(1);
    expect(structure.unlabelledNavs, `${url} has an unlabelled <nav>`).toBe(0);
    expect(structure.navs, `${url} should have labelled navigation`).toBeGreaterThan(0);
  }

  await close();
});

test('a dialog traps focus, closes on Escape and restores focus', async ({ browser, baseURL }) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  test.skip(!INCLUDE_DEV, 'The component library is a development-only screen');
  const { page, close } = await signedIn(browser, baseURL, 'light');
  await page.goto('/admin/dev/components', { waitUntil: 'load' });

  const trigger = page.getByRole('button', { name: 'Open dialog' });
  await trigger.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // Focus started inside the dialog.
  expect(await page.evaluate(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement))).toBe(
    true,
  );

  // Tabbing right round the dialog never escapes it.
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() =>
      document.querySelector('[role="dialog"]')?.contains(document.activeElement),
    );
    expect(inside, `focus left the dialog after ${i + 1} tabs`).toBe(true);
  }

  // The page behind must not scroll while the dialog is open.
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await close();
});

test('type-to-confirm keeps the destructive action disabled until the word matches', async ({
  browser,
  baseURL,
}) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  test.skip(!INCLUDE_DEV, 'The component library is a development-only screen');
  const { page, close } = await signedIn(browser, baseURL, 'light');
  await page.goto('/admin/dev/components', { waitUntil: 'load' });

  await page.getByRole('button', { name: 'Open type-to-confirm' }).click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true });
  await expect(confirm).toBeDisabled();

  const field = page.getByRole('dialog').getByRole('textbox');
  await field.fill('wrong');
  await expect(confirm).toBeDisabled();

  await field.fill('delete');
  await expect(confirm).toBeEnabled();

  await page.keyboard.press('Escape');
  await close();
});

test('reduced motion is honoured inside the admin shell', async ({ browser, baseURL }) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await signedIn(browser, baseURL, 'light');
  await page.goto('/admin', { waitUntil: 'load' });

  const longTransitions = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.admin-root *'))
      .map((el) => {
        const style = getComputedStyle(el);
        const duration = Math.max(
          ...style.transitionDuration.split(',').map((d) => parseFloat(d) || 0),
          ...style.animationDuration.split(',').map((d) => parseFloat(d) || 0),
        );
        return duration > 0.05 ? `${el.tagName.toLowerCase()} ${duration}s` : null;
      })
      .filter(Boolean)
      .slice(0, 10),
  );

  expect(longTransitions, `reduced motion not applied to:\n${longTransitions.join('\n')}`).toEqual([]);
  await close();
});
