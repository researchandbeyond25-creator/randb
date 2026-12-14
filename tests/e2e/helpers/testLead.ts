import { Client } from 'pg';

/**
 * Synthetic leads for the GP-05 CRM tests.
 *
 * The same rule as the GP-03 helper it sits beside, for the same reason: the CRM has to be
 * exercised against real rows, and doing that by editing a genuine customer's record is not
 * acceptable. So each test brings its own obviously-labelled lead and takes it away again,
 * and every statement here is guarded on that label so it can only ever touch its own rows.
 *
 * Refuses to run against anything but a local database.
 */

export const LEAD_MARKER = 'ZZ GP-05 TEST LEAD';

function localClient(): Client {
  const url = process.env.DATABASE_URL ?? '';
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('Refusing to create test data: DATABASE_URL is not a local database.');
  }
  return new Client({ connectionString: url });
}

export type TestLead = { id: number; refCode: string; campaign: string };

/**
 * A lead as the capture path would have produced it: a conversion intent, a campaign it
 * arrived on, and an attribution row with provenance `campaign`.
 */
export async function createTestLead(): Promise<TestLead> {
  const client = localClient();
  await client.connect();
  try {
    const stamp = Date.now().toString().slice(-6);
    const refCode = `ZZGP05-${stamp}`;
    const campaign = `zz-gp05-campaign-${stamp}`;
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO inquiries
         (ref_code, name, email, phone, contact_method, service_title, budget_range, description,
          lang, status, stage, intent, interest_title, source, source_detail)
       VALUES ($1, $2, $3, '+880 1000 000000', 'email', 'Synthetic service', '5k_15k', $4,
               'en', 'pending', 'new', 'quotation', 'Synthetic interest', 'campaign', 'facebook / cpc')
       RETURNING id`,
      [
        refCode,
        `${LEAD_MARKER} client`,
        `gp05-test-${stamp}@example.invalid`,
        `${LEAD_MARKER}. Created by tests/e2e/gp05-crm-workflow.spec.ts and deleted when it finishes.`,
      ],
    );
    const id = rows[0].id;
    await client.query(
      `INSERT INTO lead_attribution
         (inquiry_id, utm_source, utm_medium, utm_campaign, referrer_host, landing_path, submit_path, provenance)
       VALUES ($1, 'facebook', 'cpc', $2, 'l.facebook.com', '/en/services', '/en', 'campaign')`,
      [id, campaign],
    );
    await client.query(
      `INSERT INTO lead_activities (inquiry_id, type, actor_label, is_system, note, detail, dedupe_key)
       VALUES ($1, 'inquiry_received', '', TRUE, '', '{}'::jsonb, 'e2e-seed')`,
      [id],
    );
    return { id, refCode, campaign };
  } finally {
    await client.end();
  }
}

/**
 * Removes the lead, and reports what the cascade took with it.
 *
 * The counts are read first and checked after, so the suite proves the deletion really did
 * clear the timeline, the follow-ups, the attribution and the notification records rather
 * than leaving orphans behind.
 */
export async function deleteTestLead(id: number): Promise<{ before: Record<string, number>; after: Record<string, number> }> {
  const client = localClient();
  await client.connect();
  try {
    const counts = async () =>
      (
        await client.query<Record<string, number>>(
          `SELECT (SELECT COUNT(*)::int FROM lead_activities    WHERE inquiry_id = $1) AS activities,
                  (SELECT COUNT(*)::int FROM lead_tasks         WHERE inquiry_id = $1) AS tasks,
                  (SELECT COUNT(*)::int FROM lead_attribution   WHERE inquiry_id = $1) AS attribution,
                  (SELECT COUNT(*)::int FROM lead_notifications WHERE inquiry_id = $1) AS notifications`,
          [id],
        )
      ).rows[0];

    const before = await counts();
    // Guarded on the marker so this can only ever remove the row it created.
    await client.query(`DELETE FROM inquiries WHERE id = $1 AND name LIKE $2`, [id, `${LEAD_MARKER}%`]);
    return { before, after: await counts() };
  } finally {
    await client.end();
  }
}

/** Looks a lead up by reference, for checking what a public submission actually stored. */
export async function leadByRef(refCode: string): Promise<Record<string, unknown> | null> {
  const client = localClient();
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT i.id, i.ref_code, i.stage, i.status, i.intent, i.interest_type, i.interest_id,
              i.interest_title, i.source, i.score,
              a.utm_source, a.utm_medium, a.utm_campaign, a.referrer_host, a.landing_path,
              a.submit_path, a.provenance,
              (SELECT COUNT(*)::int FROM lead_activities la WHERE la.inquiry_id = i.id) AS activities,
              (SELECT COUNT(*)::int FROM lead_notifications ln WHERE ln.inquiry_id = i.id) AS notifications
         FROM inquiries i LEFT JOIN lead_attribution a ON a.inquiry_id = i.id
        WHERE i.ref_code = $1`,
      [refCode],
    );
    return rows[0] ?? null;
  } finally {
    await client.end();
  }
}

/** Removes a lead captured through the public form during a test, by reference code. */
export async function deleteLeadByRef(refCode: string): Promise<void> {
  const client = localClient();
  await client.connect();
  try {
    await client.query(`DELETE FROM inquiries WHERE ref_code = $1 AND email LIKE 'gp05-%@example.invalid'`, [refCode]);
  } finally {
    await client.end();
  }
}
