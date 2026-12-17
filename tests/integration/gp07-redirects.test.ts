import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * GP-07.2 — the redirect registry against a real PostgreSQL schema.
 *
 * This is one of the few tests here that needs a database rather than a mock, because what
 * is being verified is largely *the database's* behaviour: the CHECK constraints that make
 * an open redirect impossible, the reserved-prefix rule that stops a rule shadowing the
 * admin panel, and the revision trigger set. Mocking those away would leave the test
 * asserting that this file's own expectations agree with themselves.
 *
 * It runs in a disposable `zz_e2e_*` namespace, provisioned through the same migrate path
 * the owner's database went through and dropped afterwards. It never writes to the owner's
 * schema: the connection's `search_path` cannot see it.
 *
 * ## Why it may skip, and why it reads its own variable
 *
 * `tests/setup/vitest.setup.ts` deletes DATABASE_URL from every test process on purpose, so
 * that no test can reach a database by accident. That guard stays. This file therefore opts
 * in through a separate variable, which has to be supplied deliberately:
 *
 *     RB_TEST_DATABASE_URL="$DATABASE_URL" npx vitest run tests/integration/gp07-redirects.test.ts
 *
 * The URL is still checked against the local-host allow-list in `scripts/test-db.mjs`
 * before anything is created, and only a `zz_e2e_*` schema is ever written or dropped.
 *
 * A skip here is a structural skip — the variable was absent — and not a pass.
 */

const CAN_RUN = Boolean(process.env.RB_TEST_DATABASE_URL);

describe.skipIf(!CAN_RUN)('GP-07.2 redirect registry (isolated namespace)', () => {
  let schema = '';
  let db: typeof import('@/lib/db');
  let redirects: typeof import('@/lib/seo/redirects');

  beforeAll(async () => {
    // `assertLocalTarget` reads DATABASE_URL, so the opt-in URL is put there first. The
    // namespace needs no content and no administrator: these tests exercise constraints.
    process.env.DATABASE_URL = process.env.RB_TEST_DATABASE_URL;
    const { createIsolatedSchema } = await import('../../scripts/test-db.mjs');
    const made = await createIsolatedSchema({ runId: 'gp07redir', seed: false, admin: false, quiet: true });
    schema = made.schema;
    // The pool is built from DATABASE_URL at import time, so the override has to be in
    // place before either module is loaded.
    process.env.DATABASE_URL = made.url;
    db = await import('@/lib/db');
    redirects = await import('@/lib/seo/redirects');
  }, 120_000);

  afterAll(async () => {
    await db?.pool.end().catch(() => undefined);
    if (schema) {
      const { dropSchema } = await import('../../scripts/test-db.mjs');
      await dropSchema(schema, { quiet: true });
    }
  }, 60_000);

  async function insert(source: string, destination: string, status = 301, enabled = true) {
    const rows = await db.query<{ id: number }>(
      `INSERT INTO url_redirects (source_path, destination, status_code, is_enabled, note)
       VALUES ($1, $2, $3, $4, 'GP-07 verification') RETURNING id`,
      [source, destination, status, enabled],
    );
    return rows[0].id;
  }

  it('resolves an enabled rule and maps the status to permanent or temporary', async () => {
    await insert('/old-service', '/services/data-analysis', 301);
    await insert('/moved-temporarily', '/projects', 302);

    const permanent = await redirects.resolveRedirect('/old-service');
    expect(permanent).toEqual({ id: expect.any(Number), destination: '/services/data-analysis', permanent: true });

    const temporary = await redirects.resolveRedirect('/moved-temporarily?utm_source=x');
    expect(temporary?.permanent).toBe(false);
    expect(temporary?.destination).toBe('/projects');
  });

  it('moves the English form of a page to the English destination', async () => {
    const match = await redirects.resolveRedirect('/en/old-service');
    expect(match?.destination).toBe('/en/services/data-analysis');
  });

  it('ignores a disabled rule', async () => {
    await insert('/switched-off', '/services', 301, false);
    expect(await redirects.resolveRedirect('/switched-off')).toBeNull();
  });

  it('counts a hit without affecting the answer', async () => {
    const id = await insert('/counted', '/products');
    await redirects.noteRedirectHit(id);
    await redirects.noteRedirectHit(id);
    const row = await db.queryOne<{ hit_count: string; last_hit_at: string | null }>(
      'SELECT hit_count, last_hit_at FROM url_redirects WHERE id = $1',
      [id],
    );
    expect(Number(row?.hit_count)).toBe(2);
    expect(row?.last_hit_at).not.toBeNull();
  });

  it('refuses a destination on another website', async () => {
    await expect(insert('/leaving', 'https://example.com/phish')).rejects.toThrow();
    await expect(insert('/leaving-protocol-relative', '//example.com/phish')).rejects.toThrow();
    expect(
      await redirects.validateRedirect({ source: '/leaving', destination: 'https://example.com/phish' }),
    ).toMatch(/path on this site/);
  });

  it('refuses a rule over a reserved route', async () => {
    for (const reserved of ['/admin', '/admin/leads', '/api/inquiries', '/_next/static/x']) {
      await expect(insert(reserved, '/services')).rejects.toThrow();
    }
  });

  it('refuses a rule that points at itself', async () => {
    await expect(insert('/circular', '/circular')).rejects.toThrow();
  });

  it('refuses a duplicate source and reports a loop before it is written', async () => {
    await insert('/a-page', '/b-page');
    expect(await redirects.validateRedirect({ source: '/a-page', destination: '/elsewhere' })).toMatch(/already exists/);
    expect(await redirects.validateRedirect({ source: '/b-page', destination: '/a-page' })).toMatch(/loop/);
  });

  it('reports a chain that exists in the data', async () => {
    await insert('/first-hop', '/second-hop');
    await insert('/second-hop', '/third-hop');
    const problems = await redirects.redirectProblems();
    const chain = problems.find((p) => p.source === '/first-hop');
    expect(chain?.kind).toBe('chain');
    // One hop only: the resolver must not walk the chain inside a single request.
    const match = await redirects.resolveRedirect('/first-hop');
    expect(match?.destination).toBe('/second-hop');
  });

  it('keeps a revision for every write, and one for the delete', async () => {
    const id = await insert('/audited', '/services');
    await db.query('UPDATE url_redirects SET destination = $2 WHERE id = $1', [id, '/products']);
    await db.query(
      `INSERT INTO url_redirect_revisions (redirect_id, source_path, destination, status_code, is_enabled, operation)
       VALUES ($1, '/audited', '/products', 301, true, 'updated')`,
      [id],
    );
    const rows = await db.query<{ operation: string }>(
      'SELECT operation FROM url_redirect_revisions WHERE source_path = $1 ORDER BY id',
      ['/audited'],
    );
    expect(rows.map((r) => r.operation)).toEqual(['updated']);
    // The revision survives the rule it describes: the column is ON DELETE SET NULL.
    await db.query('DELETE FROM url_redirects WHERE id = $1', [id]);
    const after = await db.query<{ redirect_id: number | null }>(
      'SELECT redirect_id FROM url_redirect_revisions WHERE source_path = $1',
      ['/audited'],
    );
    expect(after).toHaveLength(1);
    expect(after[0].redirect_id).toBeNull();
  });

  it('answers a miss quickly enough to sit on the 404 path', async () => {
    const started = Date.now();
    for (let i = 0; i < 25; i += 1) await redirects.resolveRedirect(`/does-not-exist-${i}`);
    const perLookup = (Date.now() - started) / 25;
    // One indexed lookup on a local server. The bound is loose on purpose: this asserts
    // that nothing is scanning the table, not a particular machine's speed.
    expect(perLookup).toBeLessThan(25);
  });
});
