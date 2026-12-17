import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * GP-07.4 — identity, roles, permissions and the audit trail, against a real schema.
 *
 * These are the properties that stop an administrator from quietly becoming an owner, stop
 * the last owner from being removed, stop one operator from reading another's leads, and
 * stop an audit entry from being edited after the fact. All four are enforced in SQL —
 * partial unique indexes, triggers and CHECK constraints — so they are tested against
 * PostgreSQL, with synthetic administrators, in a disposable namespace.
 *
 *     RB_TEST_DATABASE_URL="$DATABASE_URL" npx vitest run tests/security/gp07-authorization.test.ts
 *
 * A skip is a structural skip — the variable was absent — and not a pass.
 */

const CAN_RUN = Boolean(process.env.RB_TEST_DATABASE_URL);

describe.skipIf(!CAN_RUN)('GP-07.4 authorization (isolated namespace)', () => {
  let schema = '';
  let db: typeof import('@/lib/db');
  let session: typeof import('@/lib/access/session');
  let permissions: typeof import('@/lib/access/permissions');
  let audit: typeof import('@/lib/access/audit');

  let ownerId = 0;
  let operatorId = 0;
  let otherId = 0;
  let ownLeadId = 0;
  let otherLeadId = 0;
  let unassignedLeadId = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.RB_TEST_DATABASE_URL;
    const { createIsolatedSchema } = await import('../../scripts/test-db.mjs');
    const made = await createIsolatedSchema({ runId: 'gp07authz', seed: false, admin: false, quiet: true });
    schema = made.schema;
    process.env.DATABASE_URL = made.url;

    db = await import('@/lib/db');
    session = await import('@/lib/access/session');
    permissions = await import('@/lib/access/permissions');
    audit = await import('@/lib/access/audit');

    const roles = await db.query<{ id: number; key: string }>('SELECT id, key FROM admin_roles');
    const roleId = (key: string) => roles.find((r) => r.key === key)?.id ?? null;

    const made3 = await db.query<{ id: number }>(
      `INSERT INTO admins (email, password_hash, name, is_active, role_id, lead_scope)
       VALUES ('zz.owner@example.invalid', 'x', 'ZZ Owner', true, $1, 'all'),
              ('zz.operator@example.invalid', 'x', 'ZZ Operator', true, $2, 'assigned'),
              ('zz.other@example.invalid', 'x', 'ZZ Other', true, $2, 'assigned')
       RETURNING id`,
      [roleId('owner'), roleId('crm_operator')],
    );
    [ownerId, operatorId, otherId] = made3.map((r) => r.id);

    const leads = await db.query<{ id: number }>(
      `INSERT INTO inquiries (ref_code, name, email, phone, contact_method, service_title, budget_range, description, lang, assigned_to)
       VALUES ('ZZ-AZ-0001', 'ZZ Lead One', 'zz1@example.invalid', '+8801000000001', 'email', 's', 'unspecified', 'x', 'en', $1),
              ('ZZ-AZ-0002', 'ZZ Lead Two', 'zz2@example.invalid', '+8801000000002', 'email', 's', 'unspecified', 'x', 'en', $2),
              ('ZZ-AZ-0003', 'ZZ Lead Three', 'zz3@example.invalid', '+8801000000003', 'email', 's', 'unspecified', 'x', 'en', NULL)
       RETURNING id`,
      [operatorId, otherId],
    );
    [ownLeadId, otherLeadId, unassignedLeadId] = leads.map((r) => r.id);
  }, 120_000);

  afterAll(async () => {
    await db?.pool.end().catch(() => undefined);
    if (schema) {
      const { dropSchema } = await import('../../scripts/test-db.mjs');
      await dropSchema(schema, { quiet: true });
    }
  }, 60_000);

  const identity = async (id: number) => {
    const found = await session.identityFor(id, permissions.PERMISSION_KEYS);
    if (!found) throw new Error(`no identity for ${id}`);
    return found;
  };

  // One assertion directly in this suite: vitest reports a file whose every test sits in a
  // nested, skipped suite as having no suite at all, which reads like a failure.
  it('provisioned the synthetic accounts it needs', () => {
    expect(ownerId).toBeGreaterThan(0);
    expect(operatorId).toBeGreaterThan(0);
    expect(otherId).toBeGreaterThan(0);
  });

  describe('the owner role', () => {
    it('carries every permission without listing them', async () => {
      const owner = await identity(ownerId);
      expect(owner.isOwner).toBe(true);
      for (const key of permissions.PERMISSION_KEYS) expect(session.can(owner, key)).toBe(true);
    });

    it('cannot be held by two roles at once', async () => {
      await expect(
        db.query(`INSERT INTO admin_roles (key, name, is_owner) VALUES ('zz_second_owner', 'ZZ', true)`),
      ).rejects.toThrow();
    });

    it('refuses to leave the installation without an active owner', async () => {
      const roles = await db.query<{ id: number }>(`SELECT id FROM admin_roles WHERE key = 'administrator'`);
      // Demoting the only owner.
      await expect(db.query('UPDATE admins SET role_id = $2 WHERE id = $1', [ownerId, roles[0].id])).rejects.toThrow();
      // Disabling the only owner.
      await expect(db.query('UPDATE admins SET is_active = false WHERE id = $1', [ownerId])).rejects.toThrow();
      // Deleting the only owner.
      await expect(db.query('DELETE FROM admins WHERE id = $1', [ownerId])).rejects.toThrow();

      const still = await db.queryOne<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM admins a JOIN admin_roles r ON r.id = a.role_id
          WHERE r.is_owner AND a.is_active`,
      );
      expect(still?.n).toBe(1);
    });
  });

  describe('a non-owner role', () => {
    it('gets exactly the permissions its role was granted', async () => {
      const operator = await identity(operatorId);
      expect(operator.isOwner).toBe(false);
      expect(session.can(operator, 'leads.view')).toBe(true);
      // A CRM operator is not an administrator of the installation.
      for (const key of ['admins.manage', 'roles.manage', 'sessions.revoke', 'settings.edit', 'audit.view']) {
        expect(session.can(operator, key)).toBe(false);
      }
    });

    it('is denied a permission that does not exist at all', async () => {
      const operator = await identity(operatorId);
      expect(session.can(operator, 'not.a.permission')).toBe(false);
    });
  });

  describe('record-level lead scope', () => {
    it('restricts an assigned-only operator to their own leads', async () => {
      const operator = await identity(operatorId);
      expect(await session.canReachLead(operator, ownLeadId)).toBe(true);
      expect(await session.canReachLead(operator, otherLeadId)).toBe(false);
      expect(await session.canReachLead(operator, unassignedLeadId)).toBe(false);
    });

    it('includes unassigned leads for the unassigned scope', async () => {
      await db.query(`UPDATE admins SET lead_scope = 'unassigned' WHERE id = $1`, [operatorId]);
      const operator = await identity(operatorId);
      expect(await session.canReachLead(operator, ownLeadId)).toBe(true);
      expect(await session.canReachLead(operator, unassignedLeadId)).toBe(true);
      expect(await session.canReachLead(operator, otherLeadId)).toBe(false);
      await db.query(`UPDATE admins SET lead_scope = 'assigned' WHERE id = $1`, [operatorId]);
    });

    it('filters in the query rather than after it', async () => {
      const operator = await identity(operatorId);
      const scope = session.leadScopeClause(operator, 'i', 1);
      const rows = await db.query<{ id: number }>(`SELECT i.id FROM inquiries i WHERE ${scope.sql}`, scope.values);
      expect(rows.map((r) => r.id)).toEqual([ownLeadId]);
    });

    it('lets the owner reach every lead', async () => {
      const owner = await identity(ownerId);
      for (const id of [ownLeadId, otherLeadId, unassignedLeadId]) {
        expect(await session.canReachLead(owner, id)).toBe(true);
      }
    });

    it('does not let assignment alone widen authority', async () => {
      // The other operator is assigned a lead, which must not give them anything else.
      const other = await identity(otherId);
      expect(session.can(other, 'admins.manage')).toBe(false);
      expect(session.can(other, 'roles.manage')).toBe(false);
      expect(session.can(other, 'leads.view_all')).toBe(false);
      expect(await session.canReachLead(other, ownLeadId)).toBe(false);
    });
  });

  describe('every report query runs for a scope-restricted administrator', () => {
    /**
     * GP-07 acceptance: the reports were first verified as the owner, whose scope fragment
     * is the constant `TRUE`. That hid a query whose FROM clause had no `i` alias — valid
     * for an owner, a syntax error for an operator, and a 500 on four report screens. The
     * fix is one alias; this test is why it cannot come back. Every exported report
     * function is executed here with a *restricted* scope, which is the case the owner's
     * own session can never exercise.
     */
    it('answers with an assigned-only scope', async () => {
      const operator = await identity(operatorId);
      const scope = session.leadScopeClause(operator, 'i', 1);
      expect(scope.sql).not.toBe('TRUE');

      const report = await import('@/lib/bi/report');
      const { resolveRange } = await import('@/lib/bi/range');
      const range = resolveRange({ preset: '30d' });

      // Each call is awaited separately so a failure names the report that failed.
      await expect(report.managementOverview(range, scope)).resolves.toBeTruthy();
      await expect(report.stageBreakdown(range, scope)).resolves.toBeTruthy();
      await expect(report.ownerPerformance(range, scope)).resolves.toBeTruthy();
      await expect(report.demandBreakdown(range, scope)).resolves.toBeTruthy();
      await expect(report.acquisitionReport(range, scope)).resolves.toBeTruthy();
      await expect(report.trendSeries(range, scope)).resolves.toBeTruthy();
      await expect(report.operationsWarnings()).resolves.toBeTruthy();
    });

    it('counts only the leads inside that scope', async () => {
      const operator = await identity(operatorId);
      const restricted = session.leadScopeClause(operator, 'i', 1);
      const owner = await identity(ownerId);
      const unrestricted = session.leadScopeClause(owner, 'i', 1);

      const report = await import('@/lib/bi/report');
      const { resolveRange } = await import('@/lib/bi/range');
      const range = resolveRange({ preset: '90d' });

      const mine = await report.managementOverview(range, restricted);
      const all = await report.managementOverview(range, unrestricted);
      expect(mine.snapshot.total).toBe(1);
      expect(all.snapshot.total).toBeGreaterThan(mine.snapshot.total);
    });
  });

  describe('session revocation', () => {
    it('bumps the epoch, which invalidates cookies issued before it', async () => {
      const before = (await identity(operatorId)).sessionEpoch;
      await session.revokeSessions(operatorId);
      const after = (await identity(operatorId)).sessionEpoch;
      expect(after).toBe(before + 1);
    });

    it('resolves a disabled account to no identity at all', async () => {
      await db.query('UPDATE admins SET is_active = false, disabled_at = now() WHERE id = $1', [otherId]);
      expect(await session.identityFor(otherId, permissions.PERMISSION_KEYS)).toBeNull();
      await db.query('UPDATE admins SET is_active = true, disabled_at = NULL WHERE id = $1', [otherId]);
    });
  });

  describe('the audit trail', () => {
    it('records an entry with its actor, action, resource and outcome', async () => {
      const owner = await identity(ownerId);
      await audit.recordAudit({
        identity: owner,
        action: 'access.role_update',
        resourceType: 'role',
        resourceId: 'crm_operator',
        summary: 'Synthetic entry written by the GP-07 authorization test.',
      });
      const row = await db.queryOne<{ action: string; actor_label: string; outcome: string; summary: string }>(
        'SELECT action, actor_label, outcome, summary FROM admin_audit_log ORDER BY id DESC LIMIT 1',
      );
      expect(row?.action).toBe('access.role_update');
      // The label carries the account's address as well, so an entry still names who acted
      // after the account itself is gone.
      expect(row?.actor_label).toBe('ZZ Owner <zz.owner@example.invalid>');
      expect(row?.outcome).toBe('ok');
    });

    it('cannot be edited', async () => {
      await expect(db.query(`UPDATE admin_audit_log SET summary = 'rewritten' WHERE id > 0`)).rejects.toThrow();
    });

    it('cannot be deleted outside a retention run', async () => {
      await expect(db.query('DELETE FROM admin_audit_log WHERE id > 0')).rejects.toThrow();
    });

    it('can be deleted by a retention run that says so explicitly', async () => {
      await db.transaction(async (client) => {
        await client.query(`SELECT set_config('rb.retention', 'on', true)`);
        await client.query('DELETE FROM admin_audit_log WHERE id > 0');
      });
      const row = await db.queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM admin_audit_log');
      expect(row?.n).toBe(0);
    });
  });
});
