import { expect, test, type Browser, type Page } from '@playwright/test';
import { adminCookies, ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers/session';
import { createTestLead, deleteLeadByRef, deleteTestLead, leadByRef } from './helpers/testLead';
import { requireIsolation } from './helpers/isolation';

/**
 * GP-05 — the owner's path through the CRM, end to end.
 *
 * Two journeys, both against the running application and a real local database:
 *
 *   1. **Capture.** A visitor arrives on a campaign link, opens the form with a conversion
 *      intent already set, submits it, and the lead is stored with its intent, its campaign
 *      and an attribution row whose provenance says the website actually saw the campaign.
 *   2. **Working the lead.** Assign it, set a priority, qualify it, schedule a follow-up,
 *      complete it and schedule the next in one step, record a contact attempt, record a
 *      quotation, convert it — and find each of those in the history afterwards.
 *
 * Every record either is created by this suite and labelled as synthetic, or is the one the
 * suite submitted itself. Nothing touches a genuine customer's lead, and both are removed
 * at the end with the removal verified.
 *
 * No real email is sent: the development environment has no SMTP host configured, which the
 * route records as `not_configured` rather than attempting delivery.
 */

test.describe.configure({ mode: 'serial' });

type Cookie = Awaited<ReturnType<Awaited<ReturnType<Browser['newContext']>>['cookies']>>[number];
let sessionCookies: Cookie[] = [];

test.beforeAll(async ({ browser, baseURL }) => {
  // GP-06 §04.B: this spec submits the public form and works a lead through the pipeline.
  await requireIsolation(() => test.skip());
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  sessionCookies = await adminCookies(browser, baseURL);
});

async function openPanel(browser: Browser, baseURL: string | undefined): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
  await context.addCookies(sessionCookies);
  const page = await context.newPage();
  return { page, close: () => context.close() };
}

/** Submits an action form and waits for the redirect that confirms it was handled. */
async function submitAndWait(page: Page, buttonName: string) {
  await Promise.all([
    page.waitForURL(/[?&](saved|error)=/, { timeout: 20_000 }),
    page.getByRole('button', { name: buttonName, exact: true }).click(),
  ]);
}

// ---------------------------------------------------------------------------
// 1. Capture
// ---------------------------------------------------------------------------

test('a campaign visitor becomes a lead with its intent and attribution intact', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  test.setTimeout(90_000);

  const stamp = Date.now().toString().slice(-6);
  const campaign = `zz-gp05-public-${stamp}`;
  const email = `gp05-public-${stamp}@example.invalid`;
  let refCode = '';

  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  try {
    await page.goto(
      `/en?utm_source=zz-playwright&utm_medium=cpc&utm_campaign=${campaign}&intent=quotation#inquiry`,
      { waitUntil: 'load' },
    );

    // The form knows what the visitor clicked, without a second form existing for it.
    await expect(page.locator('input[name="intent"]')).toHaveValue('quotation');

    await page.fill('#name', 'ZZ GP-05 public client');
    await page.fill('#email', email);
    await page.fill('#phone', '+880 1000 000001');
    await page.selectOption('#contact_method', 'email');
    await page.selectOption('#budget_range', '5k_15k');
    await page.fill(
      '#description',
      'ZZ GP-05 synthetic submission from tests/e2e/gp05-crm-workflow.spec.ts. Deleted when the suite finishes.',
    );
    // The service list comes from the database; take whatever real option is first.
    const serviceValues = await page.locator('#service option').evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLOptionElement).value).filter(Boolean),
    );
    await page.selectOption('#service', serviceValues[0]);

    // Located by type rather than by label: the button's wording comes from the i18n
    // bundle and belongs to the site's copy, not to this test.
    await page.locator('#inquiry form button[type="submit"]').click();

    // The reference code is the receipt the visitor is shown.
    const ref = page.locator('p.font-display.font-bold').first();
    await expect(ref).toBeVisible({ timeout: 30_000 });
    refCode = ((await ref.textContent()) ?? '').trim();
    expect(refCode).toMatch(/^RB-/);

    const stored = await leadByRef(refCode);
    expect(stored, 'the submission must be in the database').not.toBeNull();
    expect(stored).toMatchObject({
      stage: 'new',
      status: 'pending',
      intent: 'quotation',
      source: 'campaign',
      provenance: 'campaign',
      utm_source: 'zz-playwright',
      utm_medium: 'cpc',
      utm_campaign: campaign,
      score: null,
    });
    // The arrival is in the history from the moment it is stored, written in the same
    // transaction as the lead itself.
    expect(Number(stored!.activities)).toBeGreaterThanOrEqual(1);
    // Both notification attempts are recorded, whatever their outcome.
    expect(Number(stored!.notifications)).toBeGreaterThanOrEqual(1);

    // And the owner can see it, with its campaign named.
    await context.close();
    const panel = await openPanel(browser, baseURL);
    await panel.page.goto(`/admin/leads?q=${refCode}`, { waitUntil: 'load' });
    await expect(panel.page.getByText(refCode).first()).toBeVisible();
    await panel.page.goto(`/admin/leads/${stored!.id}`, { waitUntil: 'load' });
    await expect(panel.page.getByText('Campaign link').first()).toBeVisible();
    await expect(panel.page.getByText(campaign).first()).toBeVisible();
    await expect(panel.page.getByText('Quotation request').first()).toBeVisible();
    await panel.close();
  } finally {
    if (refCode) {
      await deleteLeadByRef(refCode);
      expect(await leadByRef(refCode), 'the synthetic submission must be gone').toBeNull();
    }
    await context.close().catch(() => {});
  }
});

// ---------------------------------------------------------------------------
// 2. Working the lead
// ---------------------------------------------------------------------------

test('the owner can work a lead from new to converted, and the history records it', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  test.setTimeout(180_000);

  const lead = await createTestLead();
  const url = `/admin/leads/${lead.id}`;
  let cleanup: Awaited<ReturnType<typeof deleteTestLead>> | null = null;
  try {
    const { page, close } = await openPanel(browser, baseURL);

    // --- it starts unassigned, unassessed, at New ---------------------------
    await page.goto(url, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: lead.refCode })).toBeVisible();
    await expect(page.getByText('New inquiry').first()).toBeVisible();
    await expect(page.getByText('Nobody yet.').first()).toBeVisible();

    // --- assignment ---------------------------------------------------------
    const owners = await page.locator('#assigned_to option').evaluateAll((nodes) =>
      nodes.map((n) => ({ value: (n as HTMLOptionElement).value, label: (n as HTMLOptionElement).textContent ?? '' })),
    );
    const firstOwner = owners.find((o) => o.value !== '');
    expect(firstOwner, 'an administrator account must exist to assign to').toBeTruthy();
    await page.selectOption('#assigned_to', firstOwner!.value);
    await submitAndWait(page, 'Save owner');
    await expect(page.getByText(/^Assigned to /).first()).toBeVisible();
    // GP-05 asserted the old sentence, "assignment is not a permission", which was true
    // while every administrator saw everything. GP-07.4 made assignment part of a real
    // record-level boundary and rewrote the note accordingly, so the assertion follows the
    // screen's current, true statement: assignment alone grants no wider authority, and
    // reach is decided by the role's lead scope on the server.
    await expect(page.getByText(/not, by itself, a grant of wider authority/).first()).toBeVisible();
    await expect(page.getByText(/enforced on the server/).first()).toBeVisible();

    // --- priority -------------------------------------------------------------
    await page.selectOption('#priority', 'high');
    await submitAndWait(page, 'Set');
    await expect(page.getByText('Priority set to High').first()).toBeVisible();

    // --- qualification ---------------------------------------------------------
    await page.selectOption('#q-requirement_clarity', 'specific');
    await page.selectOption('#q-service_fit', 'core');
    await page.fill('#qualification_note', 'ZZ GP-05 synthetic qualification note.');
    await submitAndWait(page, 'Save qualification');
    // Two of seven answered and both good: a high score, not a low one, because an
    // unanswered question is left out of the calculation rather than counted against it.
    await expect(page.getByText('Score 100').first()).toBeVisible();
    // The completeness line as the panel actually words it: how many questions, and what
    // share of the weighted assessment they represent. The percentage is not pinned here —
    // it follows the criteria weights, and asserting it would turn a weight change into a
    // failure of this workflow test rather than of the scoring unit tests that own it.
    await expect(page.getByText(/2 of 7 questions · \d+% of the assessment/).first()).toBeVisible();
    await expect(page.getByText('High readiness').first()).toBeVisible();

    // --- override, with a reason ---------------------------------------------------
    await page.getByText('Set the score by hand instead').click();
    await page.fill('#override-score', '55');
    await page.fill('#override-reason', 'ZZ synthetic: budget is less certain than the answers suggest.');
    await submitAndWait(page, 'Override');
    await expect(page.getByText('Score overridden to 55').first()).toBeVisible();
    await expect(page.getByText('Overridden').first()).toBeVisible();
    await expect(page.getByText('Score set by hand.').first()).toBeVisible();

    // --- a follow-up ------------------------------------------------------------
    await page.fill('#task-title', 'ZZ synthetic: call about the quotation');
    await page.selectOption('#task-channel', 'phone');
    await submitAndWait(page, 'Schedule it');
    await expect(page.getByText('Follow-up scheduled').first()).toBeVisible();
    await expect(page.getByText('ZZ synthetic: call about the quotation').first()).toBeVisible();
    // The panel is explicit that a reminder is not a message.
    await expect(page.getByText(/no background scheduler/).first()).toBeVisible();

    // --- complete it and schedule the next in one step ---------------------------
    const taskId = await page
      .locator('input[name="task_id"]')
      .first()
      .getAttribute('value');
    await page.fill(`#outcome-${taskId}`, 'ZZ synthetic: spoke to them, sending a price.');
    await page.fill(`#next-${taskId}`, 'ZZ synthetic: chase the decision');
    await submitAndWait(page, 'Mark done');
    await expect(page.getByText('Follow-up completed and the next one scheduled').first()).toBeVisible();
    await expect(page.getByText('ZZ synthetic: chase the decision').first()).toBeVisible();

    // --- a contact attempt, recorded by hand ---------------------------------------
    await page.selectOption('#contact-kind', 'response');
    await page.selectOption('#contact-channel', 'whatsapp');
    await submitAndWait(page, 'Record it');
    await expect(page.getByText('Customer reply recorded').first()).toBeVisible();
    await expect(page.getByText('Customer responded').first()).toBeVisible();

    // --- a quotation, which also moves the lead ---------------------------------------
    await page.fill('#quote-note', 'ZZ synthetic: quoted the standard package.');
    await submitAndWait(page, 'Record the quotation');
    await expect(page.getByText('Quotation recorded').first()).toBeVisible();
    await expect(page.getByText('Proposal / quotation').first()).toBeVisible();

    // --- a stage that needs a reason is refused without one ------------------------------
    await page.selectOption('#stage', 'lost');
    await submitAndWait(page, 'Change stage');
    await expect(page.getByText(/Say briefly why this lead is lost/).first()).toBeVisible();

    // --- converted ----------------------------------------------------------------------
    await page.selectOption('#stage', 'converted');
    await submitAndWait(page, 'Change stage');
    await expect(page.getByText('Moved to Converted / won').first()).toBeVisible();
    await expect(page.getByText(/records a business outcome, not a payment/).first()).toBeVisible();

    // --- and the history holds all of it --------------------------------------------------
    await page.goto(url, { waitUntil: 'load' });
    for (const entry of [
      'Inquiry received',
      'Assigned',
      'Priority changed',
      'Qualification updated',
      'Follow-up scheduled',
      'Follow-up completed',
      'Customer responded',
      'Quotation discussed',
      'Stage changed',
      'Converted',
    ]) {
      await expect(page.getByText(entry, { exact: true }).first(), `history should record "${entry}"`).toBeVisible();
    }

    await close();

    // --- and deleting it takes the whole footprint, not leaving orphans -------------------
    // Asserted here rather than in the `finally` below: a throwing `finally` replaces the
    // error that brought the test there, which hides the real failure.
    cleanup = await deleteTestLead(lead.id);
    expect(cleanup.before.activities, 'the test should have produced a history').toBeGreaterThan(5);
    expect(cleanup.after).toEqual({ activities: 0, tasks: 0, attribution: 0, notifications: 0 });
  } finally {
    // A no-op when the assertions above already removed it.
    if (!cleanup) await deleteTestLead(lead.id).catch(() => {});
  }
});

// ---------------------------------------------------------------------------
// 3. The screens around the lead
// ---------------------------------------------------------------------------

test('the pipeline, follow-ups and reporting screens load against real data', async ({ browser, baseURL }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
  test.setTimeout(120_000);

  const lead = await createTestLead();
  try {
    const { page, close } = await openPanel(browser, baseURL);

    // --- the board is bounded and its cards can be moved without a mouse ------------
    await page.goto('/admin/leads/pipeline', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'New inquiry' })).toBeVisible();
    await expect(page.getByText(/Each column loads at most/)).toBeVisible();

    const card = page.locator(`form select#move-${lead.id}`);
    await expect(card).toBeVisible();
    await card.selectOption('contacted');
    await Promise.all([
      page.waitForURL(/[?&](saved|error)=/, { timeout: 20_000 }),
      page.locator(`form:has(select#move-${lead.id}) button[type="submit"]`).click(),
    ]);
    await expect(page.getByText(`${lead.refCode} → Contacted`)).toBeVisible();

    // A stage that needs a reason cannot be set from a card, and says where to set it.
    await page.goto('/admin/leads/pipeline', { waitUntil: 'load' });
    await page.locator(`form select#move-${lead.id}`).selectOption('on_hold');
    await Promise.all([
      page.waitForURL(/\/admin\/leads\/\d+/, { timeout: 20_000 }),
      page.locator(`form:has(select#move-${lead.id}) button[type="submit"]`).click(),
    ]);
    await expect(page.getByText(/Say briefly why this lead is on hold/)).toBeVisible();

    // --- the qualification queue --------------------------------------------------
    await page.goto('/admin/leads/qualification', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Qualification' })).toBeVisible();
    // The model is published on the page, weights and all, because a score has to be
    // arguable.
    await expect(page.getByText('How the score is worked out')).toBeVisible();
    await expect(page.getByText('Requirement clarity').first()).toBeVisible();
    // And no predicted likelihood is offered in place of one.
    await expect(page.getByText('Predicted win likelihood')).toBeVisible();
    await expect(page.getByText('Not tracked').first()).toBeVisible();

    // --- follow-ups ------------------------------------------------------------------
    await page.goto('/admin/leads/follow-ups', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Follow-ups' })).toBeVisible();
    await expect(page.getByText(/Nothing is emailed, texted or messaged on a schedule/)).toBeVisible();
    await expect(page.getByText('Asia/Dhaka')).toBeVisible();

    // --- attribution -------------------------------------------------------------------
    await page.goto('/admin/marketing/attribution', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Lead attribution' })).toBeVisible();
    await expect(page.getByText('Campaign link').first()).toBeVisible();
    // Missing attribution is reported as not captured, never as direct traffic.
    await expect(page.getByText('Source not captured')).toBeVisible();
    await expect(page.getByText('Website visitors')).toBeVisible();
    await expect(page.getByText('Advertising spend')).toBeVisible();

    // --- campaign performance ---------------------------------------------------------
    await page.goto('/admin/marketing/campaigns?period=all', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Campaign performance' })).toBeVisible();
    await expect(page.getByRole('link', { name: lead.campaign })).toBeVisible();
    for (const absent of ['Impressions and clicks', 'Advertising spend', 'Cost per lead', 'Return on ad spend']) {
      await expect(page.getByText(absent), `${absent} must be named as unavailable`).toBeVisible();
    }

    // --- the dashboard reads from the same definitions ------------------------------------
    await page.goto('/admin', { waitUntil: 'load' });
    await expect(page.getByText('New leads, last 30 days')).toBeVisible();
    await expect(page.getByText('Follow-ups overdue')).toBeVisible();
    await expect(page.getByText('Visitor conversion rate')).toBeVisible();

    await close();
  } finally {
    await deleteTestLead(lead.id);
  }
});
