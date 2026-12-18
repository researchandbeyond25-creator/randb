import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * GP-08.1 — company-wide figures are a permission, against a real schema.
 *
 * Before this batch, every counter on the dashboard was counted across the whole business
 * for anybody holding `dashboard.view`, while every list beneath it was scoped per
 * administrator. These tests pin the corrected rule and, as importantly, pin that the new
 * permission widens *counted figures only*: it opens no lead, no attachment and no message.
 *
 *     RB_TEST_DATABASE_URL="$DATABASE_URL" npx vitest run tests/security/gp081-dashboard-scope.test.ts
 *
 * The fixtures deliberately give each role a *different* total — 6 leads in the business,
 * 2 assigned to the operator, 1 unassigned — so a test cannot pass by every number being
 * the same. A skip is a structural skip (the variable was absent), not a pass.
 */

const CAN_RUN = Boolean(process.env.RB_TEST_DATABASE_URL);

describe.skipIf(!CAN_RUN)('GP-08.1 dashboard visibility (isolated namespace)', () => {
  let schema = '';
  let db: typeof import('@/lib/db');
  let session: typeof import('@/lib/access/session');
  let permissions: typeof import('@/lib/access/permissions');
  let metrics: typeof import('@/lib/crm/metrics');
  let tasks: typeof import('@/lib/crm/tasks');
  let leads: typeof import('@/lib/crm/leads');
  let report: typeof import('@/lib/bi/report');

  let allKeys: string[] = [];
  let ownerId = 0;
  let managerId = 0;
  let operatorId = 0;
  let pickerId = 0;
  let readerId = 0;
  let noDashboardId = 0;
  let managerRoleId = 0;

  const identity = async (id: number) => {
    const found = await session.identityFor(id, allKeys as never[]);
    if (!found) throw new Error(`no identity for admin ${id}`);
    return found;
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.RB_TEST_DATABASE_URL;
    const { createIsolatedSchema } = await import('../../scripts/test-db.mjs');
    const made = await createIsolatedSchema({ runId: 'gp081dash', seed: false, admin: false, quiet: true });
    schema = made.schema;
    process.env.DATABASE_URL = made.url;

    db = await import('@/lib/db');
    session = await import('@/lib/access/session');
    permissions = await import('@/lib/access/permissions');
    metrics = await import('@/lib/crm/metrics');
    tasks = await import('@/lib/crm/tasks');
    leads = await import('@/lib/crm/leads');
    report = await import('@/lib/bi/report');
    allKeys = [...permissions.PERMISSION_KEYS];

    const roles = await db.query<{ id: number; key: string }>('SELECT id, key FROM admin_roles');
    const roleId = (key: string) => roles.find((r) => r.key === key)?.id ?? null;

    // A management role that the owner has explicitly granted company-wide figures, built
    // the way the access screens build one: a role plus rows in admin_role_permissions.
    const [managerRole] = await db.query<{ id: number }>(
      `INSERT INTO admin_roles (key, name, description) VALUES ('zz_manager', 'ZZ Manager', 'company-wide figures') RETURNING id`,
    );
    managerRoleId = managerRole.id;
    for (const key of ['dashboard.view', 'dashboard.company_metrics', 'reports.view', 'leads.view']) {
      await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [managerRoleId, key]);
    }

    // A role that may read figures but may not open the dashboard at all.
    const [noDash] = await db.query<{ id: number }>(
      `INSERT INTO admin_roles (key, name, description) VALUES ('zz_no_dashboard', 'ZZ No Dashboard', 'no dashboard') RETURNING id`,
    );
    await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [noDash.id, 'content.view']);

    // A role holding company-wide figures and nothing else: the escalation case.
    const [figuresOnly] = await db.query<{ id: number }>(
      `INSERT INTO admin_roles (key, name, description) VALUES ('zz_figures_only', 'ZZ Figures Only', 'figures only') RETURNING id`,
    );
    for (const key of ['dashboard.view', 'dashboard.company_metrics']) {
      await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [figuresOnly.id, key]);
    }

    const made5 = await db.query<{ id: number }>(
      `INSERT INTO admins (email, password_hash, name, is_active, role_id, lead_scope)
       VALUES ('zz.d.owner@example.invalid',    'x', 'ZZ Owner',    true, $1, 'all'),
              ('zz.d.manager@example.invalid',  'x', 'ZZ Manager',  true, $2, 'assigned'),
              ('zz.d.operator@example.invalid', 'x', 'ZZ Operator', true, $3, 'assigned'),
              ('zz.d.picker@example.invalid',   'x', 'ZZ Picker',   true, $3, 'unassigned'),
              ('zz.d.reader@example.invalid',   'x', 'ZZ Reader',   true, $4, 'assigned'),
              ('zz.d.nodash@example.invalid',   'x', 'ZZ No Dash',  true, $5, 'assigned')
       RETURNING id`,
      [roleId('owner'), managerRoleId, roleId('crm_operator'), figuresOnly.id, noDash.id],
    );
    [ownerId, managerId, operatorId, pickerId, readerId, noDashboardId] = made5.map((r) => r.id);

    // Six leads: two the operator owns, one unassigned, three somebody else's.
    const madeLeads = await db.query<{ id: number }>(
      `INSERT INTO inquiries (ref_code, name, email, phone, contact_method, service_title, budget_range, description, lang, assigned_to, stage)
       VALUES ('ZZ-D-0001', 'ZZ One',   'zz1@example.invalid', '+8801000000001', 'email', 's', 'unspecified', 'x', 'en', $1, 'new'),
              ('ZZ-D-0002', 'ZZ Two',   'zz2@example.invalid', '+8801000000002', 'email', 's', 'unspecified', 'x', 'en', $1, 'converted'),
              ('ZZ-D-0003', 'ZZ Three', 'zz3@example.invalid', '+8801000000003', 'email', 's', 'unspecified', 'x', 'en', NULL, 'new'),
              ('ZZ-D-0004', 'ZZ Four',  'zz4@example.invalid', '+8801000000004', 'email', 's', 'unspecified', 'x', 'en', $2, 'new'),
              ('ZZ-D-0005', 'ZZ Five',  'zz5@example.invalid', '+8801000000005', 'email', 's', 'unspecified', 'x', 'en', $2, 'qualified'),
              ('ZZ-D-0006', 'ZZ Six',   'zz6@example.invalid', '+8801000000006', 'email', 's', 'unspecified', 'x', 'en', $2, 'converted')
       RETURNING id`,
      [operatorId, managerId],
    );

    // One overdue follow-up on the operator's lead and one on somebody else's.
    await db.query(
      `INSERT INTO lead_tasks (inquiry_id, title, due_at, channel, priority, status, assigned_to)
       VALUES ($1, 'ZZ follow up mine',   now() - interval '2 days', 'phone', 'normal', 'pending', $3),
              ($2, 'ZZ follow up theirs', now() - interval '2 days', 'phone', 'normal', 'pending', $4)`,
      [madeLeads[0].id, madeLeads[3].id, operatorId, managerId],
    );
  }, 120_000);

  afterAll(async () => {
    await db?.pool.end().catch(() => undefined);
    if (schema) {
      const { dropSchema } = await import('../../scripts/test-db.mjs');
      await dropSchema(schema, { quiet: true });
    }
  });

  it('the owner is shown the whole business', async () => {
    const owner = await identity(ownerId);
    const scope = session.aggregateScopeClause(owner, 'i', 1);
    expect(scope.companyWide, 'the owner holds every permission, so figures are company-wide').toBe(true);
    const counts = await metrics.snapshot('all', scope);
    expect(counts.total).toBe(6);
    expect(counts.converted).toBe(2);
    expect(counts.unassigned).toBe(1);
  });

  it('a role the owner granted company-wide figures sees the same totals as the owner', async () => {
    const manager = await identity(managerId);
    // The manager's record scope is 'assigned' — three leads — so this is the permission
    // doing the work and not a wide lead scope.
    expect(manager.leadScope).toBe('assigned');
    expect(session.seesCompanyMetrics(manager)).toBe(true);
    const counts = await metrics.snapshot('all', session.aggregateScopeClause(manager, 'i', 1));
    expect(counts.total).toBe(6);
  });

  it('a restricted operator is counted inside their own records only', async () => {
    const operator = await identity(operatorId);
    expect(session.seesCompanyMetrics(operator)).toBe(false);
    const scope = session.aggregateScopeClause(operator, 'i', 1);
    expect(scope.companyWide).toBe(false);
    const counts = await metrics.snapshot('all', scope);
    expect(counts.total, 'the operator owns two of the six leads').toBe(2);
    expect(counts.converted).toBe(1);
    expect(counts.unassigned, 'no lead of theirs is unassigned').toBe(0);
  });

  it('assigned and unassigned scopes produce different, correct totals', async () => {
    const assigned = await metrics.snapshot('all', session.aggregateScopeClause(await identity(operatorId), 'i', 1));
    const picker = await identity(pickerId);
    const withUnassigned = await metrics.snapshot('all', session.aggregateScopeClause(picker, 'i', 1));
    expect(assigned.total).toBe(2);
    // The picker owns none, and sees the one lead nobody owns.
    expect(withUnassigned.total).toBe(1);
    expect(withUnassigned.unassigned).toBe(1);
  });

  it('a role without dashboard access is refused the dashboard whatever its figures permission', async () => {
    const noDash = await identity(noDashboardId);
    expect(session.can(noDash, 'dashboard.view')).toBe(false);
    expect(session.can(noDash, 'dashboard.company_metrics')).toBe(false);
  });

  it('company-wide figures do not open a single lead, attachment or message', async () => {
    const reader = await identity(readerId);
    expect(session.seesCompanyMetrics(reader), 'this role does hold the figures permission').toBe(true);
    // It holds dashboard.view and dashboard.company_metrics, and nothing else.
    expect(session.can(reader, 'leads.view')).toBe(false);
    expect(session.can(reader, 'leads.files')).toBe(false);
    expect(session.can(reader, 'comms.view')).toBe(false);
    const someLead = await db.queryOne<{ id: number }>('SELECT id FROM inquiries ORDER BY id LIMIT 1');
    expect(await session.canReachLead(reader, someLead!.id), 'a figures permission must not reach a record').toBe(false);
    const listed = await leads.listLeads({ viewer: reader, sort: 'newest' }, 1);
    expect(listed.rows.length, 'no lead rows without leads.view').toBe(0);
  });

  it('withdrawing the grant narrows an existing session at its next request', async () => {
    const before = await identity(managerId);
    expect(session.seesCompanyMetrics(before)).toBe(true);
    await db.query('DELETE FROM admin_role_permissions WHERE role_id = $1 AND permission_key = $2', [
      managerRoleId,
      'dashboard.company_metrics',
    ]);
    // No sign-out, no epoch bump: the identity is resolved from the database per request,
    // so the next page load is already narrower.
    const after = await identity(managerId);
    expect(session.seesCompanyMetrics(after)).toBe(false);
    const counts = await metrics.snapshot('all', session.aggregateScopeClause(after, 'i', 1));
    expect(counts.total, 'three leads are assigned to this manager').toBe(3);
    await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [
      managerRoleId,
      'dashboard.company_metrics',
    ]);
  });

  it('follow-up counts follow the figures permission; the list follows the record scope', async () => {
    const operator = await identity(operatorId);
    const scope = session.aggregateScopeClause(operator, 'i', 1);
    const scoped = await tasks.taskCounts(operator.id, scope);
    const wide = await tasks.taskCounts(operator.id, { sql: 'TRUE', values: [], companyWide: true });
    expect(wide.overdue, 'two overdue follow-ups exist in the business').toBe(2);
    expect(scoped.overdue, 'one of them is on a lead this operator may open').toBe(1);
    // GP-08.2-R — the list takes a record scope. The aggregate scope is not assignable here,
    // which is the point: `listTasks` returns reference codes and customer names.
    const rows = await tasks.listTasks('overdue', {
      ownerId: operator.id,
      scope: session.recordScopeClause(operator, 'i', 1),
    });
    expect(rows.map((r) => r.title)).toEqual(['ZZ follow up mine']);
  });

  it('within one scope, a counter agrees with the list it links to', async () => {
    const operator = await identity(operatorId);
    const counts = await metrics.snapshot('all', session.aggregateScopeClause(operator, 'i', 1));
    const listed = await leads.listLeads({ viewer: operator, sort: 'newest' }, 1);
    expect(counts.total).toBe(listed.total);
  });

  it('an empty scope gives zeros and a null rate, not a crash and not 0%', async () => {
    const picker = await identity(pickerId);
    await db.query('UPDATE inquiries SET assigned_to = $1 WHERE assigned_to IS NULL', [ownerId]);
    const counts = await metrics.snapshot('7d', session.aggregateScopeClause(picker, 'i', 1));
    expect(counts.total).toBe(0);
    expect(counts.period_leads).toBe(0);
    expect(metrics.rate(counts.period_converted, counts.period_leads), 'no denominator means null, not zero').toBeNull();
    await db.query('UPDATE inquiries SET assigned_to = NULL WHERE ref_code = $1', ['ZZ-D-0003']);
  });

  it('the report workspace still answers for a restricted role', async () => {
    const operator = await identity(operatorId);
    const { presetRange } = await import('@/lib/bi/range');
    const range = presetRange('30d');
    const scope = session.leadScopeClause(operator, 'i', 1);
    const overview = await report.managementOverview(range, scope);
    expect(overview, 'a restricted role must get a report, not a 500').toBeTruthy();
    const stages = await report.stageBreakdown(range, scope);
    expect(Array.isArray(stages)).toBe(true);
  });

  it('the scope fragment is parameterised, so a crafted value cannot widen it', async () => {
    const operator = await identity(operatorId);
    const scope = session.aggregateScopeClause(operator, 'i', 1);
    expect(scope.sql).toContain('$1');
    expect(scope.values).toEqual([operator.id]);
    // The viewer's own id is the only value, so there is nothing a request parameter could
    // substitute: the period's placeholder is numbered after it.
    const counts = await metrics.snapshot('all', scope);
    expect(counts.total).toBe(2);
  });
});
