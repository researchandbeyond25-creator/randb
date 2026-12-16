import { expect, test, type Browser, type Page } from '@playwright/test';
import { adminCookies, ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers/session';
import { isCaptureProject } from './helpers/project';
import { createTestInquiry, deleteTestInquiry } from './helpers/testInquiry';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-03 — the redesigned forms still create, edit and delete.
 *
 * The redesign replaced every form's markup. The server actions were not touched, but
 * markup is half the contract: a renamed input, a lost hidden id or a submit button
 * outside the form would break saving without breaking the build. This exercises the
 * full round trip through the real actions and the real database.
 *
 * Isolation: every record is created by this test, carries a visible test marker in
 * its name, and is deleted at the end — including the inquiry, which the test inserts
 * itself rather than borrowing a real client's record. An earlier version edited an
 * existing inquiry and restored it afterwards; the restore raced with a navigation and
 * left genuine customer data altered. Bringing its own row removes that whole class of
 * failure. No inquiry is submitted through the public form.
 *
 * Run against a local development database only.
 */

/**
 * The marker carries a per-run id. A run that dies midway leaves its records behind,
 * and with a fixed marker the next run's `.first()` would then open the *previous*
 * run's half-edited record and read back the wrong values. The run id makes every
 * record this suite creates unambiguous, and `ZZ GP-03 test —` still identifies all of
 * them for cleanup.
 */
const PREFIX = `ZZ GP-03 test — ${Date.now().toString(36)}`;

/**
 * One project, one worker. These tests write to a shared database, and the panel is
 * opened at a fixed 1280×900 regardless of the project's device, so a second project
 * adds no coverage — it only races the first one through the same records. Running
 * both is what made the FAQ round trip read back another worker's edit.
 */
test.describe.configure({ mode: 'serial' });
test.skip(() => test.info().project.name !== 'chromium-desktop', 'single-project database test');

type Cookie = Awaited<ReturnType<Awaited<ReturnType<Browser['newContext']>>['cookies']>>[number];
let sessionCookies: Cookie[] = [];

test.beforeAll(async ({ browser, baseURL }, testInfo) => {
  /**
   * GP-06 §04.B. This file is the one that leaked: it creates FAQs through the admin UI,
   * so an interrupted run leaves rows nobody asked for in whatever database the panel is
   * pointed at. It now runs only against a disposable namespace.
   */
  await requireIsolation(() => test.skip());
  // The scope modifier above skips the tests but not this hook.
  if (!isCaptureProject(testInfo.project.name)) return;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  sessionCookies = await adminCookies(browser, baseURL);
});

async function openPanel(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 } });
  await context.addCookies(sessionCookies);
  const page = await context.newPage();
  return { page, close: () => context.close() };
}

/** Deletes a record through the admin UI, including the type-to-confirm step. */
async function deleteViaUi(page: Page, editUrl: string, confirmWord?: string) {
  await page.goto(editUrl, { waitUntil: 'load' });
  await page.getByRole('button', { name: /^Delete /i }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  if (confirmWord) await dialog.getByRole('textbox').fill(confirmWord);
  await dialog.getByRole('button', { name: /^Delete /i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/new') && !/\/\d+$/.test(url.pathname), {
    timeout: 15_000,
  });
}

test('FAQ: create, edit, hide and delete', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await openPanel(browser, baseURL);
  const question = `${PREFIX} question`;

  // Create, filling both languages through the bilingual field.
  await page.goto('/admin/faqs/new', { waitUntil: 'load' });
  await page.fill('#question_bn', `${question} (bn)`);
  await page.fill('#question_en', question);
  await page.fill('#answer_bn', 'Bangla answer for the GP-03 round-trip test.');
  await page.fill('#answer_en', 'English answer for the GP-03 round-trip test.');
  await page.fill('#sort_order', '9001');
  await page.getByRole('button', { name: 'Add question' }).click();
  await page.waitForURL('**/admin/faqs**', { timeout: 15_000 });

  await expect(page.getByText(`${question} (bn)`).first()).toBeVisible();

  // Open it again and confirm the stored values came back into the form.
  await page.getByRole('link', { name: `${question} (bn)` }).first().click();
  await page.waitForURL(/\/admin\/faqs\/\d+/, { timeout: 15_000 });
  const editUrl = page.url();
  await expect(page.locator('#question_en')).toHaveValue(question);
  await expect(page.locator('#sort_order')).toHaveValue('9001');
  await expect(page.locator('#is_active')).toBeChecked();

  // Edit, and hide it from the website.
  await page.fill('#answer_en', 'Edited English answer.');
  await page.uncheck('#is_active');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL('**/admin/faqs**', { timeout: 15_000 });

  await page.goto(editUrl, { waitUntil: 'load' });
  await expect(page.locator('#answer_en')).toHaveValue('Edited English answer.');
  await expect(page.locator('#is_active')).not.toBeChecked();

  // Delete, then confirm it is gone from the list.
  await deleteViaUi(page, editUrl);
  await page.goto('/admin/faqs', { waitUntil: 'load' });
  await expect(page.getByText(`${question} (bn)`)).toHaveCount(0);

  await close();
});

test('Service: create, edit and delete with type-to-confirm', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await openPanel(browser, baseURL);
  const title = `${PREFIX} service`;

  await page.goto('/admin/services/new', { waitUntil: 'load' });
  await page.fill('#title', title);
  await page.fill('#summary_en', 'A service created by the GP-03 round-trip test.');
  await page.fill('#features_en', 'First point\nSecond point');
  await page.fill('#starting_price', '12345');
  await page.fill('#sort_order', '9001');
  await page.getByRole('button', { name: 'Add service' }).click();
  await page.waitForURL('**/admin/services**', { timeout: 15_000 });

  const row = page.getByRole('link', { name: title }).first();
  await expect(row).toBeVisible();
  // The list column derived from starting_price must reflect what was saved.
  await expect(page.getByRole('row', { name: new RegExp(title) })).toContainText('From');

  await row.click();
  await page.waitForURL(/\/admin\/services\/\d+/, { timeout: 15_000 });
  const editUrl = page.url();
  await expect(page.locator('#title')).toHaveValue(title);
  await expect(page.locator('#starting_price')).toHaveValue('12345');
  await expect(page.locator('#features_en')).toHaveValue('First point\nSecond point');

  await page.fill('#starting_price', '');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL('**/admin/services**', { timeout: 15_000 });
  await expect(page.getByRole('row', { name: new RegExp(title) })).toContainText('Per project');

  // Deleting a service requires typing the word, which the dialog enforces.
  await deleteViaUi(page, editUrl, 'delete');
  await page.goto('/admin/services', { waitUntil: 'load' });
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);

  await close();
});

test('Testimonial: create, edit and delete', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await openPanel(browser, baseURL);
  const name = `${PREFIX} client`;

  await page.goto('/admin/testimonials/new', { waitUntil: 'load' });
  await page.fill('#name', name);
  await page.fill('#content_en', 'A review created by the GP-03 round-trip test.');
  await page.selectOption('#rating', '4');
  await page.fill('#sort_order', '9001');
  await page.getByRole('button', { name: 'Add testimonial' }).click();
  await page.waitForURL('**/admin/testimonials**', { timeout: 15_000 });

  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('4');

  await page.getByRole('link', { name }).first().click();
  await page.waitForURL(/\/admin\/testimonials\/\d+/, { timeout: 15_000 });
  const editUrl = page.url();
  await expect(page.locator('#rating')).toHaveValue('4');

  await page.selectOption('#rating', '5');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL('**/admin/testimonials**', { timeout: 15_000 });

  await page.goto(editUrl, { waitUntil: 'load' });
  await expect(page.locator('#rating')).toHaveValue('5');

  await deleteViaUi(page, editUrl);
  await page.goto('/admin/testimonials', { waitUntil: 'load' });
  await expect(page.getByRole('link', { name })).toHaveCount(0);

  await close();
});

test('required-field validation still blocks an empty save', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await openPanel(browser, baseURL);

  await page.goto('/admin/services/new', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Add service' }).click();
  // The browser's own constraint validation must still fire: the required field keeps
  // focus and the page does not navigate.
  await expect(page).toHaveURL(/\/admin\/services\/new/);
  expect(await page.evaluate(() => (document.querySelector('#title') as HTMLInputElement)?.validity.valid)).toBe(
    false,
  );

  await close();
});

/**
 * GP-05 replaced the project-request detail panel with the lead workspace, so what this
 * test covers moved with it: the status dropdown became a pipeline stage change that
 * records itself in the lead's history, and the single internal note became a note on that
 * history. Both still have to survive a round trip, which is what is checked here.
 */
test('a stage change and a note save from the lead workspace', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');

  const record = await createTestInquiry();
  try {
    const { page, close } = await openPanel(browser, baseURL);
    const url = `/admin/leads/${record.id}`;

    await page.goto(url, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: record.refCode })).toBeVisible();
    // A freshly received lead starts at New with no score, which is the state the
    // qualification work depends on.
    await expect(page.getByText('New inquiry').first()).toBeVisible();
    await expect(page.getByText('Not assessed').first()).toBeVisible();

    await page.selectOption('#stage', 'contacted');
    await Promise.all([
      page.waitForURL(/saved=/, { timeout: 15_000 }),
      page.getByRole('button', { name: 'Change stage' }).click(),
    ]);
    await expect(page.getByText('Moved to Contacted')).toBeVisible();

    // The move is in the history, which is the record the owner consults later.
    await expect(page.getByText('Stage changed').first()).toBeVisible();
    await expect(page.getByText('New inquiry → Contacted').first()).toBeVisible();

    const marker = `Round-trip note ${Date.now()}`;
    await page.fill('#note', marker);
    await Promise.all([
      page.waitForURL(/saved=/, { timeout: 15_000 }),
      page.getByRole('button', { name: 'Add to the history' }).click(),
    ]);
    // .first() because the banner and the new timeline entry both say this.
    await expect(page.getByText('Note added').first()).toBeVisible();

    await page.goto(url, { waitUntil: 'load' });
    await expect(page.getByText(marker)).toBeVisible();
    // Written by a person, so the timeline says so rather than presenting it as something
    // the system observed.
    await expect(page.getByText('recorded by hand').first()).toBeVisible();

    // The list reflects the new stage, which is what the owner actually looks at.
    // .first() because the table and the small-screen card layout are both in the DOM;
    // CSS decides which is shown.
    await page.goto('/admin/leads?stage=contacted', { waitUntil: 'load' });
    await expect(page.getByText(record.refCode).first()).toBeVisible();

    await close();
  } finally {
    await deleteTestInquiry(record.id);
  }
});

test('the old project-request URLs still land on the right lead', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');

  const record = await createTestInquiry();
  try {
    const { page, close } = await openPanel(browser, baseURL);
    await page.goto(`/admin/inquiries/${record.id}`, { waitUntil: 'load' });
    await expect(page).toHaveURL(new RegExp(`/admin/leads/${record.id}`));
    await expect(page.getByRole('heading', { name: record.refCode })).toBeVisible();

    await page.goto('/admin/inquiries?status=pending', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/admin\/leads\?stage=new/);
    await close();
  } finally {
    await deleteTestInquiry(record.id);
  }
});

test('the synthetic test inquiry is gone once the suite finishes', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  const { page, close } = await openPanel(browser, baseURL);
  await page.goto('/admin/leads?q=ZZTEST', { waitUntil: 'load' });
  await expect(page.getByText('No leads match this view')).toBeVisible();
  await close();
});
