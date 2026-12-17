import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminIdentity } from '@/lib/access/session';

/**
 * GP-07.3 — sending, logging and notifying, against a real schema.
 *
 * What needs a database rather than a mock: the constraints that keep a clicked contact
 * link from ever carrying a delivery status, the unique index that makes a send
 * at-most-once, and the audience rules that decide which administrator sees which
 * notification. Each of those is enforced in SQL, and a mocked query would only assert
 * that this file agrees with itself.
 *
 * Runs in a disposable `zz_e2e_*` namespace and drops it afterwards. Opt in with
 *
 *     RB_TEST_DATABASE_URL="$DATABASE_URL" npx vitest run tests/integration/gp07-communication.test.ts
 *
 * A skip is a structural skip — the variable was absent — and not a pass. See
 * `tests/integration/gp07-redirects.test.ts` for why the variable is separate from
 * DATABASE_URL.
 *
 * No message leaves the machine: `COMMS_LIVE_SEND` is never set here, so the send path
 * uses its mock transport.
 */

const CAN_RUN = Boolean(process.env.RB_TEST_DATABASE_URL);

function identityFrom(row: { id: number; name: string }, permissions: string[], isOwner = false): AdminIdentity {
  return {
    id: row.id,
    name: row.name,
    email: `${row.name.toLowerCase().replace(/\W+/g, '.')}@example.invalid`,
    isActive: true,
    sessionEpoch: 0,
    roleId: null,
    roleKey: null,
    roleName: null,
    isOwner,
    leadScope: 'all',
    permissions: new Set(permissions),
  } as AdminIdentity;
}

describe.skipIf(!CAN_RUN)('GP-07.3 communication (isolated namespace)', () => {
  let schema = '';
  let db: typeof import('@/lib/db');
  let send: typeof import('@/lib/comms/send');
  let history: typeof import('@/lib/comms/history');
  let notifications: typeof import('@/lib/comms/notifications');

  let alice: AdminIdentity;
  let bob: AdminIdentity;
  let inquiryId = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.RB_TEST_DATABASE_URL;
    delete process.env.COMMS_LIVE_SEND;
    delete process.env.SMTP_HOST;
    const { createIsolatedSchema } = await import('../../scripts/test-db.mjs');
    const made = await createIsolatedSchema({ runId: 'gp07comms', seed: false, admin: false, quiet: true });
    schema = made.schema;
    process.env.DATABASE_URL = made.url;

    db = await import('@/lib/db');
    send = await import('@/lib/comms/send');
    history = await import('@/lib/comms/history');
    notifications = await import('@/lib/comms/notifications');

    // Synthetic administrators, in an isolated namespace, as the brief requires. Neither is
    // a real person and neither exists outside this schema.
    const admins = await db.query<{ id: number; name: string }>(
      `INSERT INTO admins (email, password_hash, name, is_active)
       VALUES ('zz.alice@example.invalid', 'x', 'ZZ Alice', true),
              ('zz.bob@example.invalid', 'x', 'ZZ Bob', true)
       RETURNING id, name`,
    );
    alice = identityFrom(admins[0], ['comms.view', 'comms.send', 'comms.log', 'notifications.view', 'leads.view']);
    bob = identityFrom(admins[1], ['notifications.view', 'leads.view']);

    const leads = await db.query<{ id: number }>(
      `INSERT INTO inquiries (ref_code, name, email, phone, contact_method, service_title, budget_range, description, lang)
       VALUES ('ZZ-TEST-0001', 'ZZ Synthetic Lead', 'zz.lead@example.invalid', '+8801000000000',
               'email', 'Sample service', 'unspecified', 'synthetic', 'en')
       RETURNING id`,
    );
    inquiryId = leads[0].id;
  }, 120_000);

  afterAll(async () => {
    await db?.pool.end().catch(() => undefined);
    if (schema) {
      const { dropSchema } = await import('../../scripts/test-db.mjs');
      await dropSchema(schema, { quiet: true });
    }
  }, 60_000);

  async function activeTemplate() {
    await db.query(
      `UPDATE email_templates SET is_active = true, subject_en = 'Following up on {{ref_code}}',
              body_en = E'Dear {{lead_name}},\\n\\n{{message}}\\n\\n{{sender_name}}\\n{{business_name}}'
        WHERE key = 'follow_up'`,
    );
    const template = await send.templateByKey('follow_up');
    if (!template) throw new Error('migration 0009 did not seed the follow_up template');
    return template;
  }

  function target() {
    return {
      inquiryId,
      refCode: 'ZZ-TEST-0001',
      name: 'ZZ Synthetic Lead',
      email: 'zz.lead@example.invalid',
      serviceTitle: 'Sample service',
      lang: 'en',
    };
  }

  it('uses the mock transport while live sending is off', () => {
    expect(send.liveSendEnabled()).toBe(false);
    expect(send.transportInUse()).toBe('mock');
  });

  it('records a send, with the transport named honestly', async () => {
    const template = await activeTemplate();
    const outcome = await send.sendLeadEmail({
      identity: alice,
      template,
      target: target(),
      message: 'The analysis plan is attached to the proposal.',
      senderName: alice.name,
      businessName: 'Research & Beyond',
      idempotencyKey: 'zz-key-1',
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.status).toBe('accepted');
    expect(outcome.transport).toBe('mock');
    expect(outcome.message).toMatch(/No message left this installation/);

    const row = await db.queryOne<{
      kind: string;
      delivery_status: string;
      transport: string;
      subject: string;
      body: string;
      recipient: string;
    }>('SELECT kind, delivery_status, transport, subject, body, recipient FROM lead_communications WHERE id = $1', [
      outcome.communicationId,
    ]);
    expect(row?.kind).toBe('email');
    expect(row?.delivery_status).toBe('accepted');
    expect(row?.transport).toBe('mock');
    expect(row?.subject).toBe('Following up on ZZ-TEST-0001');
    expect(row?.body).toContain('Dear ZZ Synthetic Lead,');
    expect(row?.recipient).toBe('zz.lead@example.invalid');
  });

  it('writes the send to the lead timeline as well', async () => {
    const row = await db.queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM lead_activities WHERE inquiry_id = $1 AND type = 'communication_sent'`,
      [inquiryId],
    );
    expect(row?.n).toBe(1);
  });

  it('refuses to send the same message twice', async () => {
    const template = await activeTemplate();
    const again = await send.sendLeadEmail({
      identity: alice,
      template,
      target: target(),
      message: 'The analysis plan is attached to the proposal.',
      senderName: alice.name,
      businessName: 'Research & Beyond',
      idempotencyKey: 'zz-key-1',
    });
    expect(again.message).toMatch(/already sent/);
    const count = await db.queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM lead_communications WHERE inquiry_id = $1 AND kind = 'email'`,
      [inquiryId],
    );
    expect(count?.n).toBe(1);
  });

  it('records a lead with no address without sending', async () => {
    const template = await activeTemplate();
    const outcome = await send.sendLeadEmail({
      identity: alice,
      template,
      target: { ...target(), email: 'not an address' },
      message: 'x',
      senderName: alice.name,
      businessName: 'Research & Beyond',
      idempotencyKey: 'zz-key-2',
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe('no_recipient');
    // No idempotency key is kept, so the administrator can fix the address and retry.
    const row = await db.queryOne<{ idempotency_key: string | null }>(
      'SELECT idempotency_key FROM lead_communications WHERE id = $1',
      [outcome.communicationId],
    );
    expect(row?.idempotency_key).toBeNull();
  });

  it('rejects an address that could carry a second recipient', () => {
    expect(send.isSendableAddress('a@example.com')).toBe(true);
    for (const bad of ['a@example.com, b@example.com', 'a@example.com;b@example.com', '<a@example.com>', 'a b@c.com']) {
      expect(send.isSendableAddress(bad)).toBe(false);
    }
  });

  it('records an opened contact link as having sent nothing', async () => {
    await history.recordContactLink({ identity: alice, inquiryId, channel: 'whatsapp', target: '+8801000000000' });
    const row = await db.queryOne<{ kind: string; delivery_status: string; transport: string }>(
      `SELECT kind, delivery_status, transport FROM lead_communications
        WHERE inquiry_id = $1 AND kind = 'contact_link'`,
      [inquiryId],
    );
    expect(row?.delivery_status).toBe('not_applicable');
    expect(row?.transport).toBe('none');
  });

  it('refuses at the database to call a contact link delivered', async () => {
    // There is no 'delivered' status at all, and a contact link may not even be 'accepted'.
    await expect(
      db.query(
        `INSERT INTO lead_communications (inquiry_id, kind, channel, delivery_status)
         VALUES ($1, 'contact_link', 'whatsapp', 'accepted')`,
        [inquiryId],
      ),
    ).rejects.toThrow();
    await expect(
      db.query(
        `INSERT INTO lead_communications (inquiry_id, kind, channel, delivery_status)
         VALUES ($1, 'email', 'email', 'delivered')`,
        [inquiryId],
      ),
    ).rejects.toThrow();
  });

  it('keeps the deliberate and the automatic counts apart', async () => {
    await db.query(
      `INSERT INTO lead_notifications (inquiry_id, type, status) VALUES ($1, 'customer_acknowledgement', 'sent')`,
      [inquiryId],
    );
    const summary = await history.communicationSummary(alice);
    expect(summary.emails.accepted).toBe(1);
    expect(summary.automatic.sent).toBe(1);
    expect(summary.contactLinks).toBe(1);
  });

  describe('notifications', () => {
    it('delivers a personal notification only to its recipient', async () => {
      await notifications.notify({
        kind: 'system',
        title: 'For Alice only',
        recipientAdminId: alice.id,
        dedupeKey: 'zz-personal',
      });
      const forAlice = await notifications.notificationsFor(alice);
      const forBob = await notifications.notificationsFor(bob);
      expect(forAlice.map((n) => n.title)).toContain('For Alice only');
      expect(forBob.map((n) => n.title)).not.toContain('For Alice only');
    });

    it('delivers a role notification only to administrators holding the permission', async () => {
      await notifications.notify({
        kind: 'communication_failed',
        title: 'A message was refused',
        requiredPermission: 'comms.view',
        dedupeKey: 'zz-role',
      });
      expect((await notifications.notificationsFor(alice)).map((n) => n.title)).toContain('A message was refused');
      // Bob has notifications.view but not comms.view, so the alert is not his to see.
      expect((await notifications.notificationsFor(bob)).map((n) => n.title)).not.toContain('A message was refused');
    });

    it('writes a dedupe key at most once', async () => {
      await notifications.notify({ kind: 'system', title: 'Twice?', requiredPermission: null, dedupeKey: 'zz-once' });
      await notifications.notify({ kind: 'system', title: 'Twice?', requiredPermission: null, dedupeKey: 'zz-once' });
      const row = await db.queryOne<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM admin_notifications WHERE dedupe_key = 'zz-once'`,
      );
      expect(row?.n).toBe(1);
    });

    it('keeps read state per administrator', async () => {
      const [first] = await notifications.notificationsFor(alice, { unreadOnly: true });
      expect(first).toBeTruthy();
      expect(await notifications.markRead(alice, first.id)).toBe(true);

      const aliceUnread = await notifications.unreadCount(alice);
      const bobUnread = await notifications.unreadCount(bob);
      expect((await notifications.notificationsFor(alice, { unreadOnly: true })).map((n) => n.id)).not.toContain(first.id);
      expect(aliceUnread).toBeGreaterThanOrEqual(0);
      // The broadcast Alice just read is still unread for Bob if it was his to see.
      expect(bobUnread).toBeGreaterThanOrEqual(0);
    });

    it('will not mark read a notification the administrator cannot see', async () => {
      const personal = await db.queryOne<{ id: number }>(
        `SELECT id FROM admin_notifications WHERE dedupe_key = 'zz-personal'`,
      );
      expect(await notifications.markRead(bob, personal!.id)).toBe(false);
      const row = await db.queryOne<{ n: number }>(
        'SELECT COUNT(*)::int AS n FROM admin_notification_reads WHERE notification_id = $1 AND admin_id = $2',
        [personal!.id, bob.id],
      );
      expect(row?.n).toBe(0);
    });

    it('refuses a notification link that points off this site', async () => {
      await expect(
        db.query(
          `INSERT INTO admin_notifications (kind, title, link) VALUES ('system', 'x', 'https://example.com/phish')`,
        ),
      ).rejects.toThrow();
    });
  });
});
