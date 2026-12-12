import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 1,
  /**
   * GP-04A-R: one worker, deliberately.
   *
   * Playwright runs spec *files* in parallel by default, and several of these specs
   * drive the real CMS against one development database: they create, publish and
   * delete records, toggle homepage sections, and read the public pages and the
   * sitemap to check what a visitor sees. Two of those running at once read each
   * other's writes, and the failure looks like a product that would not come off the
   * website rather than like a race. They also share one cached admin session, and the
   * login endpoint is rate limited to 8 attempts per ten minutes per account, so two
   * workers re-authenticating can throttle the rest of the run.
   *
   * Serialising within a file (`describe.configure({ mode: 'serial' })`) cannot fix
   * this, because the contention is between files. Playwright has no cross-file lock,
   * so the number of workers is the control. The whole suite runs in about a minute at
   * one worker, which is not worth trading for a class of failure nobody can read.
   *
   * Override with E2E_WORKERS only for a run of read-only specs.
   */
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 1,
  reporter: [['html', { open: 'never' }]],
  use: { baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3101', trace: 'on-first-retry', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 5'] } },
  ],
});
