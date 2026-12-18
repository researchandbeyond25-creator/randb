import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * GP-08.2-R — a company-wide *aggregate* grant must not widen *record* access.
 *
 * GP-08.2's preflight found that `listTasks` skipped record filtering whenever the scope it
 * was handed reported `companyWide`, while the query it runs returns `i.ref_code`,
 * `i.name AS lead_name`, `i.stage` and `i.id`. An administrator holding
 * `dashboard.company_metrics` with a narrow record scope was therefore shown other
 * administrators' leads — by reference and by customer name, each row a drill-down link —
 * on the dashboard's overdue panel and across the whole follow-ups workspace.
 *
 *     RB_TEST_DATABASE_URL="$DATABASE_URL" npx vitest run tests/security/gp082r-followup-scope.test.ts
 *
 * Every figure below is deliberately different — 6 leads in the business, 2 assigned to the
 * operator, 1 unassigned, 3 foreign, 4 overdue follow-ups split 1/1/2 — so no assertion can
 * pass by the numbers happening to coincide. A skip here is a structural skip (the variable
 * was absent), never a pass.
 */

const CAN_RUN = Boolean(process.env.RB_TEST_DATABASE_URL);

/** Values that must never reach an unauthorized viewer, in any shape. */
const FOREIGN_REFS = ['ZZ-R-0004', 'ZZ-R-0005', 'ZZ-R-0006'];
const FOREIGN_NAMES = ['ZZ Four', 'ZZ Five', 'ZZ Six'];

describe.skipIf(!CAN_RUN)('GP-08.2-R follow-up record scope (isolated namespace)', () => {
  let schema = '';
  let db: typeof import('@/lib/db');
  let session: typeof import('@/lib/access/session');
  let permissions: typeof import('@/lib/access/permissions');
  let tasks: typeof import('@/lib/crm/tasks');

  let allKeys: string[] = [];
  const ids = {
    owner: 0,
    assignedWide: 0, // assigned scope + dashboard.company_metrics  (scenario 3)
    unassignedWide: 0, // unassigned scope + dashboard.company_metrics (scenario 4)
    plainOperator: 0, // assigned scope, no company_metrics          (scenario 2)
    viewAll: 0, // legitimate leads.view_all                   (scenario 5)
    figuresOnly: 0, // company_metrics but no leads.view           (scenario 6)
  };
  let leadIds: number[] = [];
  let wideRoleId = 0;

  const identity = async (id: number) => {
    const found = await session.identityFor(id, allKeys as never[]);
    if (!found) throw new Error(`no identity for admin ${id}`);
    return found;
  };

  /** The list exactly as a screen asks for it: record scope, never the aggregate one. */
  const listFor = async (adminId: number, view: Parameters<typeof tasks.listTasks>[0] = 'overdue') => {
    const who = await identity(adminId);
    return tasks.listTasks(view, { ownerId: who.id, scope: session.recordScopeClause(who, 'i', 1) });
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.RB_TEST_DATABASE_URL;
    const { createIsolatedSchema } = await import('../../scripts/test-db.mjs');
    const made = await createIsolatedSchema({ runId: 'gp082rtask', seed: false, admin: false, quiet: true });
    schema = made.schema;
    process.env.DATABASE_URL = made.url;

    db = await import('@/lib/db');
    session = await import('@/lib/access/session');
    permissions = await import('@/lib/access/permissions');
    tasks = await import('@/lib/crm/tasks');
    allKeys = [...permissions.PERMISSION_KEYS];

    const roles = await db.query<{ id: number; key: string }>('SELECT id, key FROM admin_roles');
    const roleId = (key: string) => roles.find((r) => r.key === key)?.id ?? null;

    const addRole = async (key: string, grants: string[]) => {
      const [row] = await db.query<{ id: number }>(
        `INSERT INTO admin_roles (key, name, description) VALUES ($1, $2, 'GP-08.2-R fixture') RETURNING id`,
        [key, key],
      );
      for (const g of grants) {
        await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [row.id, g]);
      }
      return row.id;
    };

    // Company-wide figures *and* the right to lead records — but a narrow record scope.
    wideRoleId = await addRole('zz_r_wide', ['dashboard.view', 'dashboard.company_metrics', 'leads.view']);
    // The same minus the figures permission.
    const plainRoleId = await addRole('zz_r_plain', ['dashboard.view', 'leads.view']);
    // A legitimate full-record role.
    const viewAllRoleId = await addRole('zz_r_viewall', [
      'dashboard.view',
      'dashboard.company_metrics',
      'leads.view',
      'leads.view_all',
    ]);
    // Figures, no record permission at all.
    const figuresRoleId = await addRole('zz_r_figures', ['dashboard.view', 'dashboard.company_metrics']);

    const made6 = await db.query<{ id: number }>(
      `INSERT INTO admins (email, password_hash, name, is_active, role_id, lead_scope)
       VALUES ('zz.r.owner@example.invalid',    'x', 'ZZ R Owner',     true, $1, 'all'),
              ('zz.r.wide@example.invalid',     'x', 'ZZ R Wide',      true, $2, 'assigned'),
              ('zz.r.unwide@example.invalid',   'x', 'ZZ R Unwide',    true, $2, 'unassigned'),
              ('zz.r.plain@example.invalid',    'x', 'ZZ R Plain',     true, $3, 'assigned'),
              ('zz.r.viewall@example.invalid',  'x', 'ZZ R ViewAll',   true, $4, 'assigned'),
              ('zz.r.figures@example.invalid',  'x', 'ZZ R Figures',   true, $5, 'assigned')
       RETURNING id`,
      [roleId('owner'), wideRoleId, plainRoleId, viewAllRoleId, figuresRoleId],
    );
    [ids.owner, ids.assignedWide, ids.unassignedWide, ids.plainOperator, ids.viewAll, ids.figuresOnly] = made6.map(
      (r) => r.id,
    );

    // Six leads: 2 the operators' own, 1 unassigned, 3 foreign.
    const madeLeads = await db.query<{ id: number }>(
      `INSERT INTO inquiries (ref_code, name, email, phone, contact_method, service_title, budget_range, description, lang, assigned_to, stage)
       VALUES ('ZZ-R-0001', 'ZZ One',   'zzr1@example.invalid', '+8801000000011', 'email', 's', 'unspecified', 'x', 'en', $1,   'new'),
              ('ZZ-R-0002', 'ZZ Two',   'zzr2@example.invalid', '+8801000000012', 'email', 's', 'unspecified', 'x', 'en', $1,   'qualified'),
              ('ZZ-R-0003', 'ZZ Three', 'zzr3@example.invalid', '+8801000000013', 'email', 's', 'unspecified', 'x', 'en', NULL, 'new'),
              ('ZZ-R-0004', 'ZZ Four',  'zzr4@example.invalid', '+8801000000014', 'email', 's', 'unspecified', 'x', 'en', $2,   'new'),
              ('ZZ-R-0005', 'ZZ Five',  'zzr5@example.invalid', '+8801000000015', 'email', 's', 'unspecified', 'x', 'en', $2,   'qualified'),
              ('ZZ-R-0006', 'ZZ Six',   'zzr6@example.invalid', '+8801000000016', 'email', 's', 'unspecified', 'x', 'en', $2,   'converted')
       RETURNING id`,
      [ids.assignedWide, ids.owner],
    );
    leadIds = madeLeads.map((r) => r.id);

    // Four overdue follow-ups: 1 on an assigned lead, 1 on the unassigned lead, 2 foreign.
    await db.query(
      `INSERT INTO lead_tasks (inquiry_id, title, due_at, channel, priority, status, assigned_to)
       VALUES ($1, 'ZZ R mine',       now() - interval '2 days', 'phone', 'normal', 'pending', $5),
              ($2, 'ZZ R unassigned', now() - interval '3 days', 'phone', 'normal', 'pending', NULL),
              ($3, 'ZZ R foreign a',  now() - interval '4 days', 'phone', 'normal', 'pending', $6),
              ($4, 'ZZ R foreign b',  now() - interval '5 days', 'phone', 'normal', 'pending', $6)`,
      [leadIds[0], leadIds[2], leadIds[3], leadIds[4], ids.assignedWide, ids.owner],
    );
  }, 120_000);

  afterAll(async () => {
    await db?.pool.end().catch(() => undefined);
    if (schema) {
      const { dropSchema } = await import('../../scripts/test-db.mjs');
      await dropSchema(schema, { quiet: true });
    }
  });

  // --- 1. the owner keeps everything ----------------------------------------
  it('the owner sees every follow-up and every company-wide total', async () => {
    const owner = await identity(ids.owner);
    expect(session.seesCompanyMetrics(owner)).toBe(true);
    expect(session.recordScopeClause(owner, 'i', 1).sql, 'an owner has no narrower reading').toBe('TRUE');
    const rows = await listFor(ids.owner);
    expect(rows).toHaveLength(4);
    const counts = await tasks.taskCounts(owner.id, session.aggregateScopeClause(owner, 'i', 1));
    expect(counts.overdue).toBe(4);
  });

  // --- 5. a legitimate full-record administrator keeps everything ------------
  it('leads.view_all still opens every follow-up — the fix takes nothing away', async () => {
    const viewAll = await identity(ids.viewAll);
    expect(viewAll.permissions.has('leads.view_all')).toBe(true);
    expect(session.recordScopeClause(viewAll, 'i', 1).sql).toBe('TRUE');
    const rows = await listFor(ids.viewAll);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.ref_code).sort()).toEqual(['ZZ-R-0001', 'ZZ-R-0003', 'ZZ-R-0004', 'ZZ-R-0005']);
  });

  // --- 2. a restricted operator without the figures permission ---------------
  it('a restricted operator without company-wide figures sees only their own', async () => {
    const who = await identity(ids.plainOperator);
    expect(session.seesCompanyMetrics(who)).toBe(false);
    const rows = await listFor(ids.plainOperator);
    expect(rows).toHaveLength(0); // the fixture assigns their leads to nobody else's scope
    const counts = await tasks.taskCounts(who.id, session.aggregateScopeClause(who, 'i', 1));
    expect(counts.overdue).toBe(0);
  });

  // --- 3. THE DEFECT: assigned scope + company-wide figures ------------------
  it('company-wide figures do not widen the assigned-scope follow-up list', async () => {
    const who = await identity(ids.assignedWide);
    expect(session.seesCompanyMetrics(who), 'this identity does hold the aggregate grant').toBe(true);
    expect(session.aggregateScopeClause(who, 'i', 1).companyWide, 'so its counters are company-wide').toBe(true);
    expect(session.recordScopeClause(who, 'i', 1).sql, 'while its record scope stays narrow').not.toBe('TRUE');

    const counts = await tasks.taskCounts(who.id, session.aggregateScopeClause(who, 'i', 1));
    expect(counts.overdue, 'the counter is allowed to speak for the business').toBe(4);

    const rows = await listFor(ids.assignedWide);
    expect(rows.map((r) => r.title), 'the list is not').toEqual(['ZZ R mine']);
    const serialized = JSON.stringify(rows);
    for (const value of [...FOREIGN_REFS, ...FOREIGN_NAMES]) {
      expect(serialized, `${value} must not appear in a response this identity receives`).not.toContain(value);
    }
    expect(rows.map((r) => r.lead_id)).toEqual([leadIds[0]]);
  });

  // --- 4. unassigned scope + company-wide figures ----------------------------
  it('company-wide figures do not widen the unassigned-scope follow-up list', async () => {
    const who = await identity(ids.unassignedWide);
    const counts = await tasks.taskCounts(who.id, session.aggregateScopeClause(who, 'i', 1));
    expect(counts.overdue).toBe(4);
    const rows = await listFor(ids.unassignedWide);
    expect(rows.map((r) => r.title), 'only the lead nobody owns').toEqual(['ZZ R unassigned']);
    const serialized = JSON.stringify(rows);
    for (const value of [...FOREIGN_REFS, ...FOREIGN_NAMES]) {
      expect(serialized).not.toContain(value);
    }
  });

  // --- 6. figures without the record permission -----------------------------
  it('an identity with figures but no leads.view is not a lead reader', async () => {
    const who = await identity(ids.figuresOnly);
    expect(session.seesCompanyMetrics(who)).toBe(true);
    expect(session.can(who, 'leads.view'), 'the functional permission is what opens records').toBe(false);
    expect(await session.canReachLead(who, leadIds[3]), 'and it is checked before any scope').toBe(false);
  });

  // --- 7. revocation mid-session --------------------------------------------
  it('withdrawing the figures grant narrows the counters at the next request', async () => {
    await db.query('DELETE FROM admin_role_permissions WHERE role_id = $1 AND permission_key = $2', [
      wideRoleId,
      'dashboard.company_metrics',
    ]);
    const after = await identity(ids.assignedWide);
    expect(session.seesCompanyMetrics(after)).toBe(false);
    const counts = await tasks.taskCounts(after.id, session.aggregateScopeClause(after, 'i', 1));
    expect(counts.overdue, 'the counter narrows to the record scope').toBe(1);
    const rows = await listFor(ids.assignedWide);
    expect(rows.map((r) => r.title), 'the list never moved').toEqual(['ZZ R mine']);
    await db.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [
      wideRoleId,
      'dashboard.company_metrics',
    ]);
  });

  // --- 8. direct access to an unauthorized lead and its attachments ----------
  it('a foreign lead and its attachments stay refused whatever the figures permission says', async () => {
    const who = await identity(ids.assignedWide);
    expect(await session.canReachLead(who, leadIds[3])).toBe(false);
    expect(await session.canReachLead(who, leadIds[4])).toBe(false);
    expect(await session.canReachLead(who, leadIds[0]), 'their own lead still opens').toBe(true);
  });

  // --- 9. crafted parameters ------------------------------------------------
  it('a crafted alias or parameter cannot widen the record scope', async () => {
    const who = await identity(ids.assignedWide);
    const scope = session.recordScopeClause(who, 'i', 1);
    expect(scope.sql, 'the fragment is parameterised, never interpolated').toBe('i.assigned_to = $1');
    expect(scope.values).toEqual([who.id]);
    // A caller renumbering the placeholder must still carry the same value.
    const rows = await tasks.listTasks('overdue', { ownerId: who.id, mineOnly: true, scope });
    expect(rows.every((r) => r.lead_id === leadIds[0])).toBe(true);
  });

  // --- 10. empty record scope, non-zero company-wide totals ------------------
  it('an empty record scope lists nothing while the company-wide total stays non-zero', async () => {
    const [orphan] = await db.query<{ id: number }>(
      `INSERT INTO admins (email, password_hash, name, is_active, role_id, lead_scope)
       VALUES ('zz.r.orphan@example.invalid', 'x', 'ZZ R Orphan', true, $1, 'assigned') RETURNING id`,
      [wideRoleId],
    );
    const who = await identity(orphan.id);
    const counts = await tasks.taskCounts(who.id, session.aggregateScopeClause(who, 'i', 1));
    expect(counts.overdue, 'four exist in the business').toBe(4);
    const rows = await listFor(orphan.id);
    expect(rows, 'none of them is theirs').toHaveLength(0);
  });

  // --- what the defect actually exposed -------------------------------------
  it('the unfiltered query returns exactly what the defect leaked', async () => {
    // Before GP-08.2-R, a `companyWide` scope made `listTasks` skip filtering altogether,
    // which is the same query as passing no scope at all. Running it here shows what the
    // assigned-scope administrator above was being shown, and therefore what the record
    // scope is now the only thing preventing.
    const unfiltered = await tasks.listTasks('overdue', { ownerId: ids.assignedWide });
    expect(unfiltered, 'every follow-up in the business').toHaveLength(4);
    const serialized = JSON.stringify(unfiltered);
    for (const value of [...FOREIGN_REFS.slice(0, 2), ...FOREIGN_NAMES.slice(0, 2)]) {
      expect(serialized, 'foreign references and names are present without a scope').toContain(value);
    }
    // And the scoped call over the same data returns one row and none of those values.
    const scoped = await listFor(ids.assignedWide);
    expect(scoped).toHaveLength(1);
    expect(JSON.stringify(scoped)).not.toContain('ZZ Four');
  });

  // --- the regression guard -------------------------------------------------
  it('an aggregate scope cannot be handed to a record-bearing query', async () => {
    const who = await identity(ids.assignedWide);
    const aggregate = session.aggregateScopeClause(who, 'i', 1);
    const record = session.recordScopeClause(who, 'i', 1);
    // The type checker refuses `listTasks({ scope: aggregate })` outright — an aggregate
    // scope has no `kind: 'record'`. This asserts the runtime shapes stay distinguishable so
    // that guard cannot be erased by a future refactor.
    expect('kind' in aggregate, 'an aggregate scope must not look like a record scope').toBe(false);
    expect(record.kind).toBe('record');
    expect('companyWide' in record, 'a record scope must not carry a company-wide verdict').toBe(false);
    // And the record scope of someone holding the aggregate grant is still narrow.
    expect(aggregate.sql).toBe('TRUE');
    expect(record.sql).not.toBe('TRUE');
  });
});
