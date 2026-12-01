import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_SAFE !== 'true', 'Requires a positively verified isolated local server');
test('public bilingual smoke', async ({ page }) => {
  await page.goto('/'); await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await page.goto('/en'); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
