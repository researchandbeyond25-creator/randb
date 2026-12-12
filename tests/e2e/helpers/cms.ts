import { expect, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Driving the GP-04 CMS through its own admin screens.
 *
 * Shared by the owner-workflow spec and the public-page spec so both exercise the
 * same path an owner takes. Nothing here touches the database directly: a helper that
 * wrote rows itself would stop proving that the panel can.
 */

export type Entity = 'products' | 'projects' | 'case-studies';

/** A record this run created, for the teardown to remove. */
export type Created = { entity: Entity; id: string };

/** Fills an editor's fields, creates the draft, and returns its id. */
export async function createDraft(
  page: Page,
  entity: Entity,
  fields: Record<string, string>,
): Promise<string> {
  await page.goto(`/admin/content/${entity}/new`, { waitUntil: 'domcontentloaded' });
  for (const [name, value] of Object.entries(fields)) {
    await page.fill(`#${name}`, value);
  }
  await page.click('button[type="submit"]:has-text("Create as draft")');
  await page.waitForURL((url) => new RegExp(`/admin/content/${entity}/[0-9]+$`).test(url.pathname), {
    timeout: 30_000,
  });
  const id = page.url().match(/([0-9]+)(?:[?]|$)/)?.[1] ?? '';
  expect(id, 'the new record has an id').not.toBe('');
  return id;
}

/**
 * Presses one of the editor's action buttons and waits for the panel to say what
 * happened.
 *
 * Waiting on the confirmation rather than on a page load matters: a server action
 * updates the page in place, so there is no navigation to wait for, and a public
 * request made too early would be answered before the action had finished.
 */
export async function act(page: Page, label: string, confirm: string | RegExp): Promise<void> {
  await page.click(`button[type="submit"]:has-text("${label}")`);
  await expect(page.locator('main'), `after "${label}"`).toContainText(confirm, { timeout: 30_000 });
}

/**
 * Opens a type-to-confirm dialog and completes it.
 *
 * The trigger is a client component on a server-rendered page, so a click that lands
 * before React attaches its handler does nothing and leaves no trace. Rather than
 * sleep for an arbitrary period, this clicks and checks whether the dialog opened,
 * which is also how a real owner behaves when a button appears not to respond.
 */
export async function confirmDestructive(page: Page, label: string, word: string): Promise<void> {
  const dialog = page.locator('[role="dialog"]');
  const trigger = page.getByRole('button', { name: label, exact: true }).first();
  await expect(trigger).toBeVisible();
  for (let attempt = 0; attempt < 6 && !(await dialog.isVisible()); attempt++) {
    await trigger.click();
    // Generous, because a development server finishes hydrating long after `load`.
    await dialog.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  }
  await expect(dialog, `the ${label} dialog opened`).toBeVisible();
  await dialog.locator('input').fill(word);
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
}

/** Deletes every record in `created` that still carries `mark`. Best effort. */
export async function removeCreated(page: Page, created: Created[], mark: string): Promise<void> {
  for (const { entity, id } of created) {
    try {
      await page.goto(`/admin/content/${entity}/${id}`, { waitUntil: 'load' });
      if (!(await page.locator('body').innerText()).includes(mark)) continue;
      await confirmDestructive(page, 'Delete permanently', 'delete');
    } catch {
      /* already gone, or the panel is unreachable; the caller's report says so */
    }
  }
  created.length = 0;
}

/** The status a visitor with no admin session gets. */
export async function publicStatus(anon: APIRequestContext, url: string): Promise<number> {
  const res = await anon.get(url, { failOnStatusCode: false });
  return res.status();
}

/**
 * What a visitor's request actually returns, as text.
 *
 * Read over HTTP rather than through a rendered page: the sitemap is XML and has no
 * document body to read, and a "does not contain" assertion is stronger against the
 * raw response than against visible text, because it also covers metadata, inline
 * JSON and attributes.
 */
export async function publicBody(anon: APIRequestContext, url: string): Promise<string> {
  const res = await anon.get(url, { failOnStatusCode: false });
  return res.text();
}
