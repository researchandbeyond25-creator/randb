import { Client } from 'pg';

/**
 * Creates and removes a disposable inquiry for admin tests.
 *
 * The admin detail screen has to be exercised against a real row, but editing a real
 * client's record to do it is not acceptable: a failed restore leaves genuine customer
 * data altered, which is exactly what happened the first time this test was written
 * against an existing record. So the test brings its own row and takes it away again.
 *
 * Refuses to run against anything but a local database, and the row it writes is
 * obviously synthetic.
 */

const MARKER = 'ZZ GP-03 TEST RECORD';

function localClient(): Client {
  const url = process.env.DATABASE_URL ?? '';
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('Refusing to create test data: DATABASE_URL is not a local database.');
  }
  return new Client({ connectionString: url });
}

export async function createTestInquiry(): Promise<{ id: number; refCode: string }> {
  const client = localClient();
  await client.connect();
  try {
    const refCode = `ZZTEST-${Date.now().toString().slice(-6)}`;
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO inquiries
         (ref_code, name, email, phone, contact_method, service_title, budget_range,
          description, lang, status, admin_note)
       VALUES ($1, $2, $3, $4, 'email', 'Synthetic service', 'not_sure', $5, 'en', 'pending', '')
       RETURNING id`,
      [
        refCode,
        `${MARKER} client`,
        'gp03-test@example.invalid',
        '+880 1000 000000',
        `${MARKER}. Created by tests/e2e/gp03-admin-crud.spec.ts and deleted when it finishes.`,
      ],
    );
    return { id: rows[0].id, refCode };
  } finally {
    await client.end();
  }
}

export async function deleteTestInquiry(id: number): Promise<void> {
  const client = localClient();
  await client.connect();
  try {
    // Guarded on the marker so this can only ever remove the row it created.
    await client.query(`DELETE FROM inquiries WHERE id = $1 AND name LIKE $2`, [id, `${MARKER}%`]);
  } finally {
    await client.end();
  }
}
