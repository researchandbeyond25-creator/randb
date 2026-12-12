import type { Browser, BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * A single admin sign-in, shared across specs and across worker restarts.
 *
 * The login endpoint is rate limited to 8 attempts per ten minutes per account. That
 * is a real protection and must not be raised for a test suite's convenience, so the
 * suites sign in once and reuse the session: a worker restart after a failure would
 * otherwise spend another attempt and throttle the rest of the run.
 *
 * The cache holds a session cookie, not credentials. It lives in the OS temp directory
 * rather than the repository so it cannot be committed, and it expires after fifteen
 * minutes.
 */

type Cookie = Awaited<ReturnType<BrowserContext['cookies']>>[number];

const CACHE = path.join(os.tmpdir(), 'rb-admin-e2e-session.json');
const MAX_AGE_MS = 15 * 60 * 1000;

export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? '';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';

function readCache(baseURL: string | undefined): Cookie[] | null {
  try {
    const stat = fs.statSync(CACHE);
    if (Date.now() - stat.mtimeMs > MAX_AGE_MS) return null;
    const saved = JSON.parse(fs.readFileSync(CACHE, 'utf8')) as { baseURL?: string; cookies: Cookie[] };
    if (saved.baseURL !== baseURL) return null;
    return saved.cookies?.length ? saved.cookies : null;
  } catch {
    return null;
  }
}

export async function adminCookies(browser: Browser, baseURL: string | undefined): Promise<Cookie[]> {
  const cached = readCache(baseURL);
  if (cached) {
    // Confirm the cached session still opens the panel before trusting it.
    const probe = await browser.newContext({ baseURL });
    await probe.addCookies(cached);
    const page = await probe.newPage();
    const response = await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    const ok = response !== null && !page.url().includes('/admin/login');
    await probe.close();
    if (ok) return cached;
  }

  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto('/admin/login', { waitUntil: 'load' });
  await page.fill('#email', ADMIN_EMAIL);
  await page.fill('#password', ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/admin', { timeout: 20_000 });
  const cookies = await context.cookies();
  await context.close();

  try {
    fs.writeFileSync(CACHE, JSON.stringify({ baseURL, cookies }), { mode: 0o600 });
  } catch {
    // Not cacheable; the next run simply signs in again.
  }
  return cookies;
}
