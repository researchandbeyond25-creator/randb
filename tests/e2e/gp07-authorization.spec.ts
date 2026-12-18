import { expect, test, type APIRequestContext } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import crypto from 'node:crypto';
import pg from 'pg';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers/session';

/**
 * GP-07.6 — authorization over real HTTP, against the running application.
 *
 * The unit and integration suites prove the rules; this proves the *routes* enforce them.
 * Everything here is requested directly by URL — nothing is reached by clicking a link —
 * because the question being answered is "what happens when somebody types the address of
 * a screen their role does not include", and a hidden sidebar link answers nothing.
 *
 * Runs only under the isolated runner (`npm run test:e2e:isolated`), which hands this
 * process a DATABASE_URL whose search_path is a disposable namespace. The synthetic
 * administrators created here therefore cannot exist in the owner's schema. If the
 * variable is absent, or the namespace is not disposable, every test is skipped
 * structurally — a skip, never a pass.
 */

const DB = process.env.DATABASE_URL ?? '';
const SECRET = process.env.SESSION_SECRET ?? '';
const ISOLATED = /search_path(%3D|=)zz_e2e_/.test(DB) && Boolean(SECRET);

const sign = (data: string) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

/** The same cookie the application mints at login, built here for a synthetic account. */
function cookieFor(id: number, hash: string, epoch: number): string {
  const payload = Buffer.from(
    JSON.stringify({ aid: id, exp: Date.now() + 3_600_000, version: sign(`password-version:${hash}`), epoch }),
  ).toString('base64url');
  return `rb_admin_session=${payload}.${sign(payload)}`;
}

type Person = { id: number; cookie: string };

// Deliberately not shaped like a bcrypt hash: these accounts never log in — their cookies
// are minted directly — and a hash-shaped literal trips the acceptance secret scan for no
// reason. The session version is an HMAC over whatever this string is.
const HASH = 'zz-synthetic-account-no-password';

let client: pg.Client;
let owner: Person;
let contentManager: Person;
let operator: Person;
let otherOperator: Person;
let analyst: Person;
let ownLead = 0;
let otherLead = 0;
let unassignedLead = 0;
let ownFile = 0;
let otherFile = 0;

/**
 * Every GP-07 screen the permission matrix walks. It lives at module scope because the
 * suite warms these routes once before the matrix runs: on a cold `next dev` the first
 * request to each route compiles it, and sixty cold requests inside one test exceeded the
 * 30 s test budget, which Playwright reports as the request context being closed. Warming
 * compiles each route once in the hook; no assertion and no expectation changed.
 */
const GP07_ROUTES = [
  '/admin/reports',
  '/admin/reports/leads',
  '/admin/reports/acquisition',
  '/admin/reports/team',
  '/admin/reports/operations',
  '/admin/seo',
  '/admin/seo/defaults',
  '/admin/seo/pages',
  '/admin/seo/redirects',
  '/admin/seo/diagnostics',
  '/admin/communication',
  '/admin/communication/templates',
  '/admin/communication/diagnostics',
  '/admin/notifications',
  '/admin/access/users',
  '/admin/access/users/new',
  '/admin/access/roles',
  '/admin/access/roles/new',
  '/admin/security',
  '/admin/security/audit',
];;

/**
 * GP-08.2-R — the two surfaces the follow-up record-scope correction applies to. They are
 * warmed with the routes above but kept out of `GP07_ROUTES`, which is the permission matrix
 * and expects one declared verdict per entry.
 */
const GP082R_ROUTES = ['/admin', '/admin/leads/follow-ups?view=overdue'];

test.describe.configure({ mode: 'serial' });

test.describe('GP-07 authorization over HTTP', () => {
  test.skip(!ISOLATED, 'needs the isolated runner: a disposable namespace and SESSION_SECRET');

  test.beforeAll(async () => {
    client = new pg.Client({ connectionString: DB });
    await client.connect();

    // A Playwright retry re-runs this hook, so every synthetic record carries a per-attempt
    // suffix. Cleaning up instead would not work: deleting an administrator asks the audit
    // table to blank its actor, and the audit table refuses every UPDATE — which is the
    // behaviour this batch wanted, and which is itself evidence that an actor cannot be
    // deleted away.
    const tag = crypto.randomBytes(4).toString('hex');

    const roles = await client.query<{ id: number; key: string }>('SELECT id, key FROM admin_roles');
    const roleId = (key: string) => roles.rows.find((r) => r.key === key)?.id ?? null;

    const made = await client.query<{ id: number }>(
      `INSERT INTO admins (email, password_hash, name, is_active, role_id, lead_scope)
       VALUES ('zz.e2e.' || $6 || '.admin@example.invalid',   $1, 'ZZ E2E Admin',   true, $2, 'all'),
              ('zz.e2e.' || $6 || '.content@example.invalid', $1, 'ZZ E2E Content', true, $3, 'assigned'),
              ('zz.e2e.' || $6 || '.crm@example.invalid',     $1, 'ZZ E2E CRM',     true, $4, 'unassigned'),
              ('zz.e2e.' || $6 || '.crm2@example.invalid',    $1, 'ZZ E2E CRM Two', true, $4, 'assigned'),
              ('zz.e2e.' || $6 || '.analyst@example.invalid', $1, 'ZZ E2E Analyst', true, $5, 'assigned')
       RETURNING id`,
      [HASH, roleId('administrator'), roleId('content_manager'), roleId('crm_operator'), roleId('analyst'), tag],
    );
    const [, c, k, k2, a] = made.rows.map((r) => r.id);
    // The owner used below is the namespace's *real* owner account, read back from the
    // database. Nothing synthetic is given the owner role: a second account in the owner
    // role would be legitimate — the single-owner rule is one owner *role*, and the guard
    // protects the last *active owner* — and it would quietly make the last-owner test
    // below vacuous, because demoting one of two owners is allowed and should be.
    const ownerRow = await client.query<{ id: number; password_hash: string; session_epoch: number }>(
      `SELECT a.id, a.password_hash, a.session_epoch
         FROM admins a JOIN admin_roles r ON r.id = a.role_id
        WHERE r.is_owner AND a.is_active ORDER BY a.id LIMIT 1`,
    );
    const ownerReal = ownerRow.rows[0];
    owner = { id: ownerReal.id, cookie: cookieFor(ownerReal.id, ownerReal.password_hash, ownerReal.session_epoch) };
    contentManager = { id: c, cookie: cookieFor(c, HASH, 0) };
    operator = { id: k, cookie: cookieFor(k, HASH, 0) };
    otherOperator = { id: k2, cookie: cookieFor(k2, HASH, 0) };
    analyst = { id: a, cookie: cookieFor(a, HASH, 0) };

    const leads = await client.query<{ id: number }>(
      `INSERT INTO inquiries (ref_code, name, email, phone, contact_method, service_title,
                              budget_range, description, lang, assigned_to)
       VALUES ('ZZ-' || $3 || '-01', 'ZZ Lead Own',   'zz1@example.invalid', '+8801000000001', 'email', 's', 'unspecified', 'x', 'en', $1),
              ('ZZ-' || $3 || '-02', 'ZZ Lead Other', 'zz2@example.invalid', '+8801000000002', 'email', 's', 'unspecified', 'x', 'en', $2),
              ('ZZ-' || $3 || '-03', 'ZZ Lead Free',  'zz3@example.invalid', '+8801000000003', 'email', 's', 'unspecified', 'x', 'en', NULL)
       RETURNING id`,
      [operator.id, otherOperator.id, tag],
    );
    [ownLead, otherLead, unassignedLead] = leads.rows.map((r) => r.id);

    const files = await client.query<{ id: number }>(
      `INSERT INTO inquiry_files (inquiry_id, original_name, stored_name, mime_type, size_bytes)
       VALUES ($1, 'own.pdf', 'zz-e2e-own.pdf', 'application/pdf', 10),
              ($2, 'other.pdf', 'zz-e2e-other.pdf', 'application/pdf', 10)
       RETURNING id`,
      [ownLead, otherLead],
    );
    [ownFile, otherFile] = files.rows.map((r) => r.id);

    // GP-08.2-R — one overdue follow-up on this operator's lead and one on a foreign lead.
    // Without the foreign row there is nothing for a widened list to leak, so the
    // assertions below would pass on an empty screen.
    await client.query(
      `INSERT INTO lead_tasks (inquiry_id, title, due_at, channel, priority, status, assigned_to)
       VALUES ($1, 'ZZ task own',     now() - interval '2 days', 'phone', 'normal', 'pending', $3),
              ($2, 'ZZ task foreign', now() - interval '3 days', 'phone', 'normal', 'pending', $4)`,
      [ownLead, otherLead, operator.id, otherOperator.id],
    );

    // Compile every screen the matrix walks, once, as the owner. This hook, not the test,
    // pays for the dev server's first-hit compilation; the matrix then measures only the
    // guard's answer. The owner is allowed everywhere, so a non-200 here would be a broken
    // route rather than an authorization result, and the matrix would report it anyway.
    test.setTimeout(240_000);
    const warm = await playwrightRequest.newContext({ baseURL: process.env.E2E_BASE_URL });
    try {
      for (const route of [...GP07_ROUTES, ...GP082R_ROUTES]) {
        await warm.get(route, { headers: { cookie: owner.cookie }, maxRedirects: 0 });
      }
    } finally {
      await warm.dispose();
    }
  });

  test.afterAll(async () => {
    if (client) await client.end();
  });

  const as = async (request: APIRequestContext, cookie: string, path: string) =>
    request.get(path, { headers: { cookie }, maxRedirects: 0 });

  /** 200 means allowed; a redirect to /admin/not-permitted means refused by the guard. */
  const verdict = (status: number, location: string | undefined) => {
    if (status === 200) return 'allowed';
    if (location?.includes('/admin/not-permitted')) return 'refused';
    if (location?.includes('/admin/login')) return 'no-session';
    return `other:${status}`;
  };

  test('every GP-07 screen refuses a role that does not hold its permission', async ({ request }) => {
    const routes = GP07_ROUTES;

    // What each role must be able to reach, derived from db/access-registry.json presets.
    const expected: Record<string, Record<string, 'allowed' | 'refused'>> = {
      content: {
        '/admin/reports': 'refused',
        '/admin/reports/leads': 'refused',
        '/admin/reports/acquisition': 'refused',
        '/admin/reports/team': 'refused',
        '/admin/reports/operations': 'refused',
        '/admin/seo': 'allowed',
        '/admin/seo/defaults': 'allowed',
        '/admin/seo/pages': 'allowed',
        '/admin/seo/redirects': 'allowed',
        '/admin/seo/diagnostics': 'allowed',
        '/admin/communication': 'refused',
        '/admin/communication/templates': 'refused',
        '/admin/communication/diagnostics': 'refused',
        '/admin/notifications': 'allowed',
        '/admin/access/users': 'refused',
        '/admin/access/users/new': 'refused',
        '/admin/access/roles': 'refused',
        '/admin/access/roles/new': 'refused',
        '/admin/security': 'refused',
        '/admin/security/audit': 'refused',
      },
      crm: {
        '/admin/reports': 'allowed',
        '/admin/reports/leads': 'allowed',
        '/admin/reports/acquisition': 'allowed',
        '/admin/reports/team': 'allowed',
        '/admin/reports/operations': 'allowed',
        '/admin/seo': 'refused',
        '/admin/seo/defaults': 'refused',
        '/admin/seo/pages': 'refused',
        '/admin/seo/redirects': 'refused',
        '/admin/seo/diagnostics': 'refused',
        '/admin/communication': 'allowed',
        '/admin/communication/templates': 'allowed',
        '/admin/communication/diagnostics': 'allowed',
        '/admin/notifications': 'allowed',
        '/admin/access/users': 'refused',
        '/admin/access/users/new': 'refused',
        '/admin/access/roles': 'refused',
        '/admin/access/roles/new': 'refused',
        '/admin/security': 'refused',
        '/admin/security/audit': 'refused',
      },
      analyst: {
        '/admin/reports': 'allowed',
        '/admin/reports/leads': 'allowed',
        '/admin/reports/acquisition': 'allowed',
        '/admin/reports/team': 'allowed',
        '/admin/reports/operations': 'allowed',
        '/admin/seo': 'allowed',
        '/admin/seo/defaults': 'refused',
        '/admin/seo/pages': 'allowed',
        '/admin/seo/redirects': 'allowed',
        '/admin/seo/diagnostics': 'allowed',
        '/admin/communication': 'refused',
        '/admin/communication/templates': 'refused',
        '/admin/communication/diagnostics': 'refused',
        '/admin/notifications': 'refused',
        '/admin/access/users': 'refused',
        '/admin/access/users/new': 'refused',
        '/admin/access/roles': 'refused',
        '/admin/access/roles/new': 'refused',
        '/admin/security': 'refused',
        '/admin/security/audit': 'refused',
      },
    };

    const people: [string, Person][] = [
      ['content', contentManager],
      ['crm', operator],
      ['analyst', analyst],
    ];

    const wrong: string[] = [];
    for (const [label, person] of people) {
      for (const route of routes) {
        const response = await as(request, person.cookie, route);
        const got = verdict(response.status(), response.headers().location);
        const want = expected[label][route];
        if (got !== want) wrong.push(`${label} ${route}: expected ${want}, got ${got}`);
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([]);
  });

  test('the owner reaches every GP-07 screen', async ({ request }) => {
    const refused: string[] = [];
    for (const route of ['/admin/reports', '/admin/seo', '/admin/communication', '/admin/access/users', '/admin/access/roles', '/admin/security', '/admin/security/audit', '/admin/notifications']) {
      const response = await as(request, owner.cookie, route);
      if (response.status() !== 200) refused.push(`${route} → ${response.status()}`);
    }
    expect(refused, refused.join('\n')).toEqual([]);
  });

  test('no session reaches nothing, and a bad signature is not a session', async ({ request }) => {
    const anonymous = await request.get('/admin/security', { maxRedirects: 0 });
    expect(verdict(anonymous.status(), anonymous.headers().location)).toBe('no-session');

    const tampered = operator.cookie.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
    const forged = await as(request, tampered, '/admin/reports');
    expect(verdict(forged.status(), forged.headers().location)).toBe('no-session');
  });

  test('record-level lead access is enforced on the lead screen', async ({ request }) => {
    // The operator holds `unassigned` scope: their own lead and the free one, not another's.
    const own = await as(request, operator.cookie, `/admin/leads/${ownLead}`);
    expect(own.status(), 'own lead').toBe(200);

    const free = await as(request, operator.cookie, `/admin/leads/${unassignedLead}`);
    expect(free.status(), 'unassigned lead').toBe(200);

    const foreign = await as(request, operator.cookie, `/admin/leads/${otherLead}`);
    expect([403, 404], `another operator's lead returned ${foreign.status()}`).toContain(foreign.status());

    // The second operator holds `assigned` scope only: the free lead is out of reach too.
    const freeForStrict = await as(request, otherOperator.cookie, `/admin/leads/${unassignedLead}`);
    expect([403, 404], `assigned-only scope reached an unassigned lead (${freeForStrict.status()})`).toContain(freeForStrict.status());
  });

  test('an attachment cannot be fetched by id across the record boundary', async ({ request }) => {
    const mine = await as(request, operator.cookie, `/api/admin/files/${ownFile}`);
    expect([200, 404], `own attachment returned ${mine.status()}`).toContain(mine.status());

    const theirs = await as(request, operator.cookie, `/api/admin/files/${otherFile}`);
    expect([403, 404], `another operator's attachment returned ${theirs.status()}`).toContain(theirs.status());

    const anonymous = await request.get(`/api/admin/files/${ownFile}`, { maxRedirects: 0 });
    expect([401, 403, 307], `anonymous attachment fetch returned ${anonymous.status()}`).toContain(anonymous.status());
  });

  test('a server action refuses an identity that does not hold its permission', async ({ browser, baseURL }) => {
    // The form is loaded as the owner, then the session is swapped for a content manager
    // and submitted. The POST carries the action id, so the action really executes — under
    // the weaker identity. A guard that only hid the link would let this through.
    const context = await browser.newContext({ baseURL });
    const domain = new URL(baseURL ?? 'http://127.0.0.1').hostname;
    const value = owner.cookie.split('=').slice(1).join('=');
    await context.addCookies([{ name: 'rb_admin_session', value, domain, path: '/' }]);
    const page = await context.newPage();
    await page.goto('/admin/access/roles/new', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('form')).toHaveCount(1);

    const before = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM admin_roles');

    await context.clearCookies();
    const weak = contentManager.cookie.split('=').slice(1).join('=');
    await context.addCookies([{ name: 'rb_admin_session', value: weak, domain, path: '/' }]);

    await page.fill('#key', 'zz_escalated');
    await page.fill('#name', 'ZZ Escalated');
    await page.locator('form button[type="submit"]').first().click();
    await page.waitForLoadState('domcontentloaded');

    const after = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM admin_roles');
    expect(after.rows[0].n, 'the role count changed, so the action ran for an identity without roles.manage')
      .toBe(before.rows[0].n);
    const created = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_roles WHERE key = 'zz_escalated'`);
    expect(created.rows[0].n).toBe(0);

    await context.close();
  });

  test('revoking a session stops the cookie that was valid a moment ago', async ({ request }) => {
    const before = await as(request, analyst.cookie, '/admin/reports');
    expect(before.status(), 'the analyst session should start valid').toBe(200);

    await client.query('UPDATE admins SET session_epoch = session_epoch + 1 WHERE id = $1', [analyst.id]);

    const after = await as(request, analyst.cookie, '/admin/reports');
    expect(verdict(after.status(), after.headers().location), 'a revoked cookie still opened a screen').toBe('no-session');
  });

  test('disabling an account stops its session immediately', async ({ request }) => {
    const before = await as(request, contentManager.cookie, '/admin/seo');
    expect(before.status(), 'the content manager session should start valid').toBe(200);

    await client.query('UPDATE admins SET is_active = false, disabled_at = now() WHERE id = $1', [contentManager.id]);

    const after = await as(request, contentManager.cookie, '/admin/seo');
    expect(verdict(after.status(), after.headers().location), 'a disabled account still opened a screen').toBe('no-session');

    await client.query('UPDATE admins SET is_active = true, disabled_at = NULL WHERE id = $1', [contentManager.id]);
  });

  test('a cross-origin POST carrying a valid session changes nothing', async ({ request }) => {
    // Two defences are in play, and this separates them.
    //
    // A POST to a form route without a `Next-Action` header is not a server-action call at
    // all: the framework renders the page and nothing runs. So the status is uninteresting —
    // what matters is that the record is untouched, which is asserted here. The defence that
    // stops a *real* cross-site submission from a browser is the session cookie's SameSite
    // attribute, checked in the next test: without the cookie there is no identity to abuse.
    const before = await client.query<{ updated_at: string }>('SELECT updated_at FROM seo_defaults ORDER BY id LIMIT 1');

    const response = await request.post('/admin/seo/defaults', {
      headers: {
        cookie: owner.cookie,
        origin: 'https://not-this-site.example',
        'content-type': 'application/x-www-form-urlencoded',
      },
      data: 'title_suffix_bn=cross-origin+probe&title_suffix_en=cross-origin+probe',
      maxRedirects: 0,
      failOnStatusCode: false,
    });
    expect(response.status(), 'the request was answered, which is expected').toBeGreaterThan(0);

    const after = await client.query<{ updated_at: string }>('SELECT updated_at FROM seo_defaults ORDER BY id LIMIT 1');
    expect(String(after.rows[0]?.updated_at), 'a cross-origin request modified a record').toBe(String(before.rows[0]?.updated_at));

    const probe = await client.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM seo_defaults
        WHERE title_suffix_bn = 'cross-origin probe' OR title_suffix_en = 'cross-origin probe'`,
    );
    expect(probe.rows[0].n, 'the cross-origin payload was written').toBe(0);
  });

  test('the session and consent cookies carry their protective attributes', async ({ browser, baseURL, request }) => {
    // Read off the running server rather than the source: an attribute set in a helper
    // nobody calls protects nothing. The sign-in is driven through the real login screen
    // because `/admin/login` submits a server action: a bare form POST to that path is not
    // a sign-in at all, it only re-renders the page, which is why the earlier version of
    // this check saw a 200 with no Set-Cookie. The credentials are the isolated
    // namespace's own seeded administrator, and one sign-in spends one of the eight
    // attempts the login rate limit allows, so the limit is left intact.
    const context = await browser.newContext({ baseURL });
    try {
      const page = await context.newPage();
      await page.goto('/admin/login', { waitUntil: 'load' });
      await page.fill('#email', ADMIN_EMAIL);
      await page.fill('#password', ADMIN_PASSWORD);
      await page.click('button[type="submit"]');
      await page.waitForURL('**/admin', { timeout: 20_000 });

      const session = (await context.cookies()).find((c) => c.name === 'rb_admin_session');
      expect(session, 'the sign-in set no rb_admin_session cookie').toBeTruthy();
      expect(session!.httpOnly, 'the session cookie must be httpOnly').toBe(true);
      // SameSite=Lax is the reason a cross-site POST arrives with no session at all.
      expect(['Lax', 'Strict'], 'the session cookie must be sameSite=lax or stricter').toContain(session!.sameSite);
      expect(session!.path, 'the session cookie must be scoped to the whole site').toBe('/');
    } finally {
      await context.close();
    }

    const consent = await request.post('/api/consent', {
      headers: { 'content-type': 'application/json' },
      data: { analytics: false, marketing: false, source: 'banner_save', locale: 'en' },
      failOnStatusCode: false,
    });
    const cookies = consent.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value);
    const consentCookie = cookies.find((c) => c.startsWith('rb_consent='));
    expect(consentCookie, `no rb_consent cookie in ${cookies.length} set-cookie header(s); the endpoint answered ${consent.status()}`).toBeTruthy();
    // rb_consent is deliberately readable by the page, and that is the GP-06 design, not an
    // oversight: the banner must know before hydration whether to render at all. The cookie
    // is signed, so a browser that edits it loses its permission rather than gaining one
    // (the tamper case is asserted in tests/e2e/gp06-consent-gate.spec.ts), and it carries no
    // name, email or address. The session cookie above, which does grant authority, is
    // httpOnly. See src/lib/consent/state.ts:consentCookieOptions.
    expect(consentCookie!, 'rb_consent is read by the banner and must not be httpOnly').not.toMatch(/httponly/i);
    expect(consentCookie!, 'rb_consent must be sameSite=lax or stricter').toMatch(/samesite=(lax|strict)/i);
    expect(consentCookie!, 'rb_consent must be scoped to the whole site').toMatch(/path=\//i);
    // `secure` is conditional on HTTPS by design: this server speaks plain HTTP on
    // 127.0.0.1, so its absence here is correct, and the preflight checks it for production.
  });

  /**
   * GP-08.1 — company-wide figures are a permission, over HTTP.
   *
   * The unit suite pins the SQL; these pin what the server actually sends to a browser,
   * which is where a leak would happen: a counter rendered from company-wide data, or a
   * lead's reference appearing in a list a restricted operator should not be shown.
   */
  test('the dashboard tells a restricted operator that its figures are their own', async ({ request }) => {
    const response = await as(request, operator.cookie, '/admin');
    expect(response.status(), 'a CRM operator holds dashboard.view').toBe(200);
    const html = await response.text();
    expect(html, 'the scope of the figures must be stated on the page').toContain('Your leads only');
    expect(html).not.toContain('Company-wide.');

    // The foreign lead must not appear anywhere in what the server sent — not in a list,
    // not in a serialized payload, not in a hidden component.
    const foreign = await client.query<{ ref_code: string; name: string }>(
      'SELECT ref_code, name FROM inquiries WHERE id = $1',
      [otherLead],
    );
    expect(html, 'a lead outside the operator\'s scope reached the page').not.toContain(foreign.rows[0].ref_code);
    expect(html).not.toContain(foreign.rows[0].name);
  });

  test('the owner is told the figures are company-wide', async ({ request }) => {
    const response = await as(request, owner.cookie, '/admin');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('Company-wide.');
    expect(html).not.toContain('Your leads only');
  });

  test('granting the figures permission widens the totals and nothing else', async ({ request }) => {
    // The second CRM operator is used here, not the analyst: this describe is serial, and by
    // this point the analyst's session has deliberately been revoked and the content
    // manager's account disabled by the two tests above. Reusing either cookie would measure
    // those refusals again rather than this grant.
    const before = await as(request, otherOperator.cookie, '/admin');
    expect(before.status(), 'the CRM operator preset holds dashboard.view').toBe(200);
    expect(await before.text()).toContain('Your leads only');

    const role = await client.query<{ id: number }>(
      `SELECT r.id FROM admin_roles r JOIN admins a ON a.role_id = r.id WHERE a.id = $1`,
      [otherOperator.id],
    );
    await client.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [
      role.rows[0].id,
      'dashboard.company_metrics',
    ]);
    try {
      const after = await as(request, otherOperator.cookie, '/admin');
      const html = await after.text();
      expect(html, 'the same session is wider at its next request, with no sign-out').toContain('Company-wide.');
      // Widened figures, and only figures: the record screens answer exactly as before. This
      // operator's scope is `assigned`, so another operator's lead is out of reach.
      const lead = await as(request, otherOperator.cookie, `/admin/leads/${ownLead}`);
      expect(verdict(lead.status(), lead.headers().location), 'a figures grant must not open a record').not.toBe('allowed');
      const file = await as(request, otherOperator.cookie, `/api/admin/files/${ownFile}`);
      expect(file.status(), 'a figures grant must not open an attachment').not.toBe(200);
    } finally {
      await client.query('DELETE FROM admin_role_permissions WHERE role_id = $1 AND permission_key = $2', [
        role.rows[0].id,
        'dashboard.company_metrics',
      ]);
    }
  });

  /**
   * GP-08.2-R — the correction, over HTTP, on both affected screens.
   *
   * The defect this pins was not theoretical: with `dashboard.company_metrics` granted, the
   * dashboard's overdue panel and the whole follow-ups workspace listed every follow-up in
   * the business, each row carrying a reference code, the customer's name and a link to a
   * lead the viewer may not open. Asserting that the link 404s would miss the point — the
   * name and the reference are the disclosure. These tests read what the server actually
   * sent and require those values to be absent from it.
   */
  test('company-wide figures do not widen the follow-up lists on either screen', async ({ request }) => {
    const role = await client.query<{ id: number }>(
      `SELECT r.id FROM admin_roles r JOIN admins a ON a.role_id = r.id WHERE a.id = $1`,
      [operator.id],
    );
    const foreign = await client.query<{ ref_code: string; name: string }>(
      'SELECT ref_code, name FROM inquiries WHERE id = $1',
      [otherLead],
    );
    const { ref_code: foreignRef, name: foreignName } = foreign.rows[0];
    const own = await client.query<{ ref_code: string }>('SELECT ref_code FROM inquiries WHERE id = $1', [ownLead]);

    await client.query('INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2)', [
      role.rows[0].id,
      'dashboard.company_metrics',
    ]);
    try {
      for (const path of ['/admin', '/admin/leads/follow-ups?view=overdue']) {
        const response = await as(request, operator.cookie, path);
        expect(response.status(), `${path} must still open for this operator`).toBe(200);
        const html = await response.text();
        expect(html, `${path} leaked a foreign reference code`).not.toContain(foreignRef);
        expect(html, `${path} leaked a foreign customer name`).not.toContain(foreignName);
        expect(html, `${path} leaked a foreign follow-up`).not.toContain('ZZ task foreign');
        expect(html, `${path} must still show this operator's own follow-up`).toContain('ZZ task own');
      }
      // The figures themselves are allowed to be company-wide; that is the whole permission.
      const dashboard = await as(request, operator.cookie, '/admin');
      expect(await dashboard.text(), 'the counters may speak for the business').toContain('Company-wide.');
      // And the record routes stay refused, as GP-08.1 established.
      const lead = await as(request, operator.cookie, `/admin/leads/${otherLead}`);
      expect(verdict(lead.status(), lead.headers().location)).not.toBe('allowed');
      const file = await as(request, operator.cookie, `/api/admin/files/${otherFile}`);
      expect(file.status()).not.toBe(200);
    } finally {
      await client.query('DELETE FROM admin_role_permissions WHERE role_id = $1 AND permission_key = $2', [
        role.rows[0].id,
        'dashboard.company_metrics',
      ]);
    }
    // Without the grant the screens are unchanged for this operator: still their own leads.
    const after = await as(request, operator.cookie, '/admin/leads/follow-ups?view=overdue');
    const html = await after.text();
    expect(html).toContain('ZZ task own');
    expect(html).not.toContain(foreignRef);
    expect(own.rows[0].ref_code, 'fixture sanity: the two references differ').not.toBe(foreignRef);
  });

  test('the last active owner cannot be demoted or disabled, even in SQL', async () => {
    const demote = await client
      .query('UPDATE admins SET role_id = (SELECT id FROM admin_roles WHERE key = $1) WHERE id = $2', ['analyst', owner.id])
      .then(() => null)
      .catch((error: Error) => error.message);
    expect(demote, 'demoting the last owner was accepted').toBeTruthy();

    const disable = await client
      .query('UPDATE admins SET is_active = false WHERE id = $1', [owner.id])
      .then(() => null)
      .catch((error: Error) => error.message);
    expect(disable, 'disabling the last owner was accepted').toBeTruthy();

    const second = await client
      .query(`UPDATE admin_roles SET is_owner = true WHERE key = 'analyst'`)
      .then(() => null)
      .catch((error: Error) => error.message);
    expect(second, 'a second owner role was accepted').toBeTruthy();
  });
});
