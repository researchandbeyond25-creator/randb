import { expect, test } from '@playwright/test';

/**
 * GP-03 — the development-only admin previews must not exist in production.
 *
 * Signing in first matters: unauthenticated these routes redirect to the login page,
 * which looks like containment but only proves the auth guard works. The real question
 * is whether a signed-in administrator can reach them in a production build. This test
 * signs in and then asserts a 404.
 *
 * Point it at a production server:
 *   E2E_BASE_URL=http://localhost:3200 npx playwright test tests/e2e/gp03-dev-containment.spec.ts
 *
 * Against a development server the pages are supposed to work, so the expectation
 * flips on GP03_EXPECT_DEV=1.
 */

const EMAIL = process.env.ADMIN_EMAIL ?? '';
const PASSWORD = process.env.ADMIN_PASSWORD ?? '';
const EXPECT_AVAILABLE = process.env.GP03_EXPECT_DEV === '1';

const DEV_ROUTES = ['/admin/dev/components', '/admin/dev/section-manager'];

test('development previews and their navigation are absent in production', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');

  // One sign-in for the whole file: the login rate limiter allows 8 attempts per ten
  // minutes per account, and that protection is not something to work around.
  await page.goto('/admin/login', { waitUntil: 'load' });
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/admin', { timeout: 20_000 });

  // The navigation must not offer what the server will refuse.
  const devHeading = page.getByText('Development only', { exact: false });
  if (EXPECT_AVAILABLE) {
    await expect(devHeading.first()).toBeVisible();
  } else {
    await expect(devHeading).toHaveCount(0);
    for (const route of DEV_ROUTES) {
      await expect(page.locator(`a[href="${route}"]`)).toHaveCount(0);
    }
  }

  // Signed in, so this tests containment rather than the auth redirect.
  for (const route of DEV_ROUTES) {
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    const status = response?.status() ?? 0;

    if (EXPECT_AVAILABLE) {
      expect(status, `${route} should be available in development`).toBe(200);
      expect(page.url(), `${route} should not redirect in development`).toContain(route);
    } else {
      expect(status, `${route} must return 404 in production`).toBe(404);
    }
  }
});
