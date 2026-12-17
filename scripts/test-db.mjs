/**
 * Disposable database namespaces for the end-to-end suite.
 *
 *   node --env-file=.env scripts/test-db.mjs create [runId]   provision one, print its URL
 *   node --env-file=.env scripts/test-db.mjs drop <schema>     remove one
 *   node --env-file=.env scripts/test-db.mjs list              show every test namespace
 *   node --env-file=.env scripts/test-db.mjs sweep [--minutes N] [--all] [--dry-run]
 *
 * ---------------------------------------------------------------------------
 * Why this exists
 *
 * Until GP-06 the Playwright suite drove the real admin panel against the owner's own
 * development database. Most of it cleaned up after itself, but cleanup that lives at the
 * end of a test only runs when the test gets there: an interrupted or flaky run left
 * labelled rows behind — three inactive `ZZ GP-03 test` FAQ records over the life of the
 * project, each found later by hand. `workers: 1` and `afterEach` do not fix that, because
 * neither of them runs when the process is killed.
 *
 * The fix is to stop writing to the owner's data at all. Each run gets its own schema,
 * built from the same baseline and migrations, seeded with the same fixtures, and dropped
 * afterwards. If a run is interrupted, what is left behind is one empty namespace with a
 * name that says what it is and when it was made — and `sweep` removes it. The owner's
 * tables are untouched whatever happens, because the connection cannot see them.
 *
 * ---------------------------------------------------------------------------
 * Why a schema and not a database
 *
 * The application role deliberately has neither SUPERUSER nor CREATEDB, and GP-04A's
 * decision not to grant it either still holds. `CREATE SCHEMA` needs no such privilege.
 * Isolation comes from `?options=-c search_path=<schema>`, which pg passes to the server as
 * a startup option: the session resolves every unqualified table inside that schema and
 * **`public` is deliberately not on the path**, so a missing table is a loud error rather
 * than a silent write into the owner's row.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { clientConfig, sanitizeConnectionString } from './pg-config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export const SCHEMA_PREFIX = 'zz_e2e_';

/**
 * Refuses anything that is not unmistakably a local server.
 *
 * Host allow-list, not a deny-list: a typo in a deny-list fails open, and the cost of
 * failing open here is writing test rows into production.
 */
export function assertLocalTarget(url = process.env.DATABASE_URL ?? '') {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a URL. Refusing to provision a test namespace.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    throw new Error(
      `Refusing to provision a test namespace: ${host} is not a local database. ` +
        'Isolated test runs are only ever created on 127.0.0.1 or localhost.',
    );
  }
  if (process.env.DATABASE_SSL === 'true') {
    // A local server does not need TLS, and a TLS-configured URL is a sign the environment
    // is pointed at a managed provider even if the host string looks local.
    throw new Error('Refusing to provision a test namespace: DATABASE_SSL=true suggests a managed database.');
  }
  return { host, database: parsed.pathname.replace(/^\//, '') };
}

/** `zz_e2e_<time>_<random>` — sortable, unique, and obviously disposable. */
export function newRunId() {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return `${stamp}_${randomBytes(3).toString('hex')}`;
}

export function schemaNameFor(runId) {
  const safe = String(runId).toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!safe) throw new Error('A test run id must contain at least one usable character.');
  return `${SCHEMA_PREFIX}${safe}`.slice(0, 63);
}

/** The DATABASE_URL that resolves to one namespace and nothing else. */
export function urlForSchema(schema, base = process.env.DATABASE_URL) {
  const url = new URL(sanitizeConnectionString(base));
  // Only the disposable schema. `public` is left off on purpose; see the header.
  url.searchParams.set('options', `-c search_path=${schema}`);
  return url.href;
}

function connect(url = process.env.DATABASE_URL) {
  return new pg.Client({ ...clientConfig(), connectionString: sanitizeConnectionString(url) });
}

async function withClient(url, fn) {
  const client = connect(url);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Builds one namespace: schema, baseline, migrations, seed data, admin account.
 *
 * The migrations and the seed are run as child processes with DATABASE_URL overridden,
 * rather than reimplemented here, so an isolated run exercises exactly the same setup path
 * the owner's own database went through. A second implementation would be a second thing to
 * keep in step, and the first divergence would be invisible.
 */
export async function createIsolatedSchema({ runId = newRunId(), seed = true, admin = true, quiet = false } = {}) {
  assertLocalTarget();
  const schema = schemaNameFor(runId);
  const url = urlForSchema(schema);
  const say = (m) => { if (!quiet) console.log(m); };

  await withClient(undefined, async (client) => {
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
    // A comment is the only durable place to record why a schema exists, and `sweep` prints
    // it so a leftover namespace explains itself.
    // COMMENT ON takes no bind parameters, so the text is inlined. It is machine-written
    // (a fixed sentence and an ISO timestamp) and quotes are doubled regardless.
    const note = `Disposable Playwright namespace, created ${new Date().toISOString()}. Safe to drop.`;
    await client.query(`COMMENT ON SCHEMA ${schema} IS '${note.replace(/'/g, "''")}'`);
  });
  say(`✔ namespace ${schema} created`);

  const childEnv = { ...process.env, DATABASE_URL: url };
  // `node --env-file=.env` would put the owner's DATABASE_URL back, so the child is started
  // without it and inherits the override instead.
  const node = (script, args = []) =>
    execFileSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
      cwd: root,
      env: childEnv,
      stdio: quiet ? 'pipe' : 'inherit',
    });

  node('migrate.mjs');
  say(`✔ baseline and migrations applied into ${schema}`);

  // GP-07.4: the authorization registry. Without it no permission exists, so every admin
  // route would deny every request and an isolated run would be testing an installation
  // nobody could use. Runs before the admin account so the owner role is there to assign.
  node('sync-access.mjs');
  say('✔ authorization registry synchronised');

  if (seed) {
    node('seed.mjs');
    say('✔ seed content written');
  }
  if (admin) {
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set so the isolated namespace has an account to sign in with.');
    }
    node('create-admin.mjs');
    say('✔ test administrator created (same credentials as the development account)');
  }

  return { runId, schema, url };
}

export async function dropSchema(schema, { quiet = false } = {}) {
  assertLocalTarget();
  if (!schema.startsWith(SCHEMA_PREFIX)) {
    throw new Error(`Refusing to drop ${schema}: only ${SCHEMA_PREFIX}* namespaces are disposable.`);
  }
  await withClient(undefined, (client) => client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
  if (!quiet) console.log(`✔ namespace ${schema} dropped`);
}

export async function listSchemas() {
  assertLocalTarget();
  return withClient(undefined, async (client) => {
    const { rows } = await client.query(
      `SELECT n.nspname AS schema,
              obj_description(n.oid, 'pg_namespace') AS note,
              (SELECT COUNT(*)::int FROM information_schema.tables t WHERE t.table_schema = n.nspname) AS tables
         FROM pg_namespace n
        WHERE n.nspname LIKE $1
        ORDER BY n.nspname`,
      [`${SCHEMA_PREFIX}%`],
    );
    return rows;
  });
}

/**
 * Removes namespaces left behind by interrupted runs.
 *
 * Age is read from the schema name's timestamp rather than from catalogue metadata, because
 * the name is the thing that is guaranteed to be there. A namespace younger than the cutoff
 * is left alone, so a sweep cannot pull the schema out from under a run that is in progress
 * in another terminal.
 */
export async function sweepStale({ minutes = 120, all = false, dryRun = false, quiet = false } = {}) {
  const rows = await listSchemas();
  const cutoff = Date.now() - minutes * 60_000;
  const removed = [];
  const kept = [];
  for (const row of rows) {
    const stamp = /^zz_e2e_(\d{14})/.exec(row.schema)?.[1];
    const made = stamp
      ? Date.parse(
          `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T` +
            `${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}Z`,
        )
      : NaN;
    const stale = all || Number.isNaN(made) || made < cutoff;
    if (!stale) {
      kept.push(row.schema);
      continue;
    }
    if (!dryRun) await dropSchema(row.schema, { quiet: true });
    removed.push(row.schema);
  }
  if (!quiet) {
    console.log(dryRun ? '(dry run — nothing was dropped)' : '');
    console.log(removed.length ? `removed: ${removed.join(', ')}` : 'nothing to remove');
    if (kept.length) console.log(`kept (newer than ${minutes} minutes): ${kept.join(', ')}`);
  }
  return { removed, kept };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'create': {
      const { schema, url } = await createIsolatedSchema({ runId: rest[0] || newRunId() });
      console.log('');
      console.log(`schema: ${schema}`);
      // The URL carries the local password, so it is written only when explicitly asked for.
      console.log(rest.includes('--print-url') ? `url: ${url}` : 'url: (pass --print-url to show it)');
      break;
    }
    case 'drop':
      if (!rest[0]) throw new Error('Name the namespace to drop.');
      await dropSchema(rest[0]);
      break;
    case 'list': {
      const rows = await listSchemas();
      if (!rows.length) console.log('no test namespaces');
      for (const row of rows) console.log(`${row.schema}  tables=${row.tables}  ${row.note ?? ''}`);
      break;
    }
    case 'sweep': {
      const idx = rest.indexOf('--minutes');
      await sweepStale({
        minutes: idx >= 0 ? Number(rest[idx + 1]) : 120,
        all: rest.includes('--all'),
        dryRun: rest.includes('--dry-run'),
      });
      break;
    }
    default:
      console.log('usage: test-db.mjs create|drop <schema>|list|sweep [--minutes N] [--all] [--dry-run]');
      process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
