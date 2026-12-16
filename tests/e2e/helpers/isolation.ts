import { Client } from 'pg';

/**
 * GP-06 — the guard that keeps mutating tests off the owner's data.
 *
 * Three GP-03 test FAQ records survived interrupted runs over the life of this project,
 * each found later by hand. The cause was not bad cleanup code; it was that cleanup only
 * runs when the test reaches it. `workers: 1` does not help, and nor does `afterEach`: a
 * killed process runs neither.
 *
 * So the rule is now structural. A spec that writes through the admin panel calls
 * `requireIsolatedDatabase()` once, and runs only when it has been given a disposable
 * namespace. Against the owner's own database those specs skip, with a message saying how
 * to run them properly, instead of quietly leaving rows behind.
 *
 * `npm run test:e2e:isolated` provides the namespace.
 */

export const ISOLATED_PREFIX = 'zz_e2e_';

export type IsolationState =
  | { isolated: true; schema: string }
  | { isolated: false; reason: string };

/**
 * What the current environment is, decided from the connection itself.
 *
 * `E2E_ISOLATED` alone is not trusted: an environment variable says what somebody intended,
 * and the question here is what the database will actually do. So the real `search_path` is
 * read back from the server, and the answer only counts as isolated when the session
 * genuinely resolves to a disposable schema.
 */
export async function isolationState(): Promise<IsolationState> {
  const url = process.env.DATABASE_URL ?? '';
  if (!/localhost|127\.0\.0\.1|\[::1\]/.test(url)) {
    return { isolated: false, reason: 'DATABASE_URL is not a local database.' };
  }
  let client: Client;
  try {
    client = new Client({ connectionString: url });
    await client.connect();
  } catch (error) {
    return { isolated: false, reason: `could not reach the database (${(error as Error).message})` };
  }
  try {
    // The column `SHOW search_path` returns is named `search_path`, not `path`.
    const { rows } = await client.query<{ search_path: string }>('SHOW search_path');
    const path = rows[0]?.search_path ?? '';
    const schema = path
      .split(',')
      .map((part) => part.trim().replace(/^"|"$/g, ''))
      .find((part) => part.startsWith(ISOLATED_PREFIX));
    if (!schema) {
      // The connection's query string is named too: when the namespace was provided but did
      // not take effect, the difference between "no options" and "options ignored" is the
      // whole diagnosis. It holds no credentials.
      const query = new URL(url).search || '(no connection options)';
      return {
        isolated: false,
        reason: `the connection resolves to ${path || 'public'}, which is the owner's own data — ${query}.`,
      };
    }
    // Belt and braces: the variable and the connection must agree, or something is wired up
    // in a way nobody intended and the safe answer is "not isolated".
    const declared = process.env.E2E_DB_SCHEMA;
    if (declared && declared !== schema) {
      return { isolated: false, reason: `E2E_DB_SCHEMA says ${declared} but the connection resolves to ${schema}.` };
    }
    return { isolated: true, schema };
  } finally {
    await client.end();
  }
}

let cached: IsolationState | null = null;

/** Memoised, because every mutating spec asks and the answer cannot change mid-run. */
export async function requireIsolatedDatabase(): Promise<IsolationState> {
  cached ??= await isolationState();
  return cached;
}

/** The message a skipped spec shows, so the reason is actionable rather than mysterious. */
export function skipReason(state: IsolationState): string {
  if (state.isolated) return '';
  return (
    `This spec writes records, so it runs only against a disposable namespace — ${state.reason} ` +
    'Run it with: npm run test:e2e:isolated'
  );
}

/** Set to run a writing spec against the owner's own local database on purpose. */
export const OWNER_DB_OVERRIDE = 'E2E_ALLOW_OWNER_DB';

/**
 * The call every record-creating spec makes, from `test.beforeAll`:
 *
 *   test.beforeAll(async () => { await requireIsolation(() => test.skip()); });
 *
 * `skip` is passed in rather than imported because Playwright's `test.skip()` works by
 * throwing from inside the hook, and it has to be *this* file's `test` object that throws.
 *
 * A non-local target is refused by `assertLocalTarget` in the runner long before here, and
 * there is no override for it. The owner's own local database is a different case: it is
 * theirs, and the escape hatch below lets them run a spec against it deliberately. No npm
 * script sets it, so nothing reaches it by accident, and it announces itself when used.
 */
export async function requireIsolation(skip: () => void): Promise<void> {
  const state = await requireIsolatedDatabase();
  if (state.isolated) return;
  if (process.env[OWNER_DB_OVERRIDE] === '1') {
    console.warn(
      `[isolation] ${OWNER_DB_OVERRIDE}=1 — this spec is writing to the owner's own database. ` +
        'Records it creates are cleaned up only if it runs to completion.',
    );
    return;
  }
  console.warn(`[isolation] skipped: ${skipReason(state)}`);
  skip();
}
