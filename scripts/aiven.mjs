// Aiven PostgreSQL provisioning, migration and verification.
//
//   node --env-file=.env.cloud-admin scripts/aiven.mjs inspect
//   node --env-file=.env.cloud-admin scripts/aiven.mjs provision
//   node --env-file=.env.cloud-admin scripts/aiven.mjs migrate
//   node --env-file=.env.cloud-admin scripts/aiven.mjs verify
//
// Expects, in an ignored env file (never on the command line):
//   AIVEN_ADMIN_URL      admin URI, e.g. postgres://avnadmin:...@<host>:19710/defaultdb
//   AIVEN_TARGET_DB      database to create and migrate into (default research_and_beyond)
//   AIVEN_APP_USER       restricted runtime role (default rb_app)
//   AIVEN_APP_PASSWORD   password for the runtime role (provision only)
//   DATABASE_CA_CERT_FILE   path to the Aiven project CA (or DATABASE_CA_CERT inline)
//   LOCAL_DATABASE_URL   local source database (migrate only)
//
// Administrative credentials are used only here, for provisioning and migration. The
// application itself runs as the restricted runtime role.
//
// TLS matches sslOptions() in src/lib/db.ts: certificate and hostname verification stay on
// and TLS parameters in the URL are stripped so they cannot override it.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const SSL_URL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslnegotiation'];

function sanitize(raw) {
  if (!raw) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  let changed = false;
  for (const name of SSL_URL_PARAMS) {
    if (url.searchParams.has(name)) {
      url.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? url.href : raw;
}

function ssl() {
  const inline = process.env.DATABASE_CA_CERT?.trim();
  if (inline) return { rejectUnauthorized: true, ca: inline };
  const file = process.env.DATABASE_CA_CERT_FILE?.trim();
  if (file) return { rejectUnauthorized: true, ca: readFileSync(file, 'utf8') };
  // Aiven signs with its own project CA, so without it verification cannot succeed.
  throw new Error('Set DATABASE_CA_CERT_FILE (or DATABASE_CA_CERT) to the Aiven project CA. Never disable verification.');
}

const ADMIN_URL = process.env.AIVEN_ADMIN_URL;
const TARGET_DB = (process.env.AIVEN_TARGET_DB || 'research_and_beyond').trim();
const APP_USER = (process.env.AIVEN_APP_USER || 'rb_app').trim();
const TABLES = ['admins', 'services', 'testimonials', 'faqs', 'settings', 'inquiries', 'inquiry_files'];

if (!ADMIN_URL) {
  console.error('AIVEN_ADMIN_URL is not set.');
  process.exit(1);
}
for (const [name, value] of [['AIVEN_TARGET_DB', TARGET_DB], ['AIVEN_APP_USER', APP_USER]]) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(value)) {
    console.error(`${name} must be a plain lowercase identifier; got ${JSON.stringify(value)}`);
    process.exit(1);
  }
}

// The runtime role must never be the administrative role: provision() resets the
// password of the role it is given, which would silently rotate the admin credential and
// would also hand the application full administrative rights.
try {
  const adminUser = decodeURIComponent(new URL(sanitize(ADMIN_URL)).username);
  if (adminUser && adminUser.toLowerCase() === APP_USER.toLowerCase()) {
    console.error(`AIVEN_APP_USER is "${APP_USER}", which is the administrative user in AIVEN_ADMIN_URL.`);
    console.error('Set AIVEN_APP_USER to a separate restricted role, such as rb_app.');
    process.exit(1);
  }
} catch {
  console.error('AIVEN_ADMIN_URL is not a valid connection URL.');
  process.exit(1);
}

/** Identifier quoting for the few statements that cannot take a parameter. */
const q = (id) => `"${id.replace(/"/g, '""')}"`;

function urlFor(database) {
  const url = new URL(sanitize(ADMIN_URL));
  url.pathname = `/${database}`;
  return url.href;
}

async function connect(database) {
  const client = new pg.Client({ connectionString: urlFor(database), ssl: ssl(), connectionTimeoutMillis: 20000 });
  await client.connect();
  return client;
}

async function withClient(database, fn) {
  const client = await connect(database);
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

function pgEnv(database) {
  const url = new URL(sanitize(ADMIN_URL));
  const caFile = process.env.DATABASE_CA_CERT_FILE?.trim();
  if (!caFile) throw new Error('migrate requires DATABASE_CA_CERT_FILE so pg_restore can verify the server certificate.');
  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
    // verify-full keeps both the chain and the hostname checked.
    PGSSLMODE: 'verify-full',
    PGSSLROOTCERT: caFile,
  };
}

async function counts(client) {
  const out = {};
  for (const t of TABLES) {
    const { rows } = await client.query(
      'SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1) AS present',
      [t],
    );
    out[t] = rows[0].present ? (await client.query(`SELECT count(*)::int n FROM ${q(t)}`)).rows[0].n : null;
  }
  return out;
}

// ---------------------------------------------------------------------------

async function inspect() {
  const client = await connect(new URL(sanitize(ADMIN_URL)).pathname.slice(1) || 'defaultdb');
  try {
    const host = new URL(sanitize(ADMIN_URL)).hostname;
    console.log(`host: ${host}`);
    console.log(`TLS:  certificate and hostname verification enabled (connection succeeded)`);
    const v = await client.query('SHOW server_version');
    console.log(`server_version: ${v.rows[0].server_version}`);
    const who = await client.query('SELECT current_user, current_database()');
    console.log(`connected as: ${who.rows[0].current_user} / ${who.rows[0].current_database}`);
    const role = await client.query(
      'SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user',
    );
    console.log(`privileges: ${JSON.stringify(role.rows[0])}`);
    const dbs = await client.query('SELECT datname FROM pg_database WHERE NOT datistemplate ORDER BY 1');
    console.log(`databases: ${dbs.rows.map((r) => r.datname).join(', ')}`);
    const target = dbs.rows.some((r) => r.datname === TARGET_DB);
    console.log(`target database ${TARGET_DB}: ${target ? 'EXISTS' : 'does not exist yet'}`);
    const appRole = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_USER]);
    console.log(`runtime role ${APP_USER}: ${appRole.rowCount ? 'EXISTS' : 'does not exist yet'}`);
    const maxConn = await client.query('SHOW max_connections');
    console.log(`max_connections: ${maxConn.rows[0].max_connections}`);

    if (target) {
      const existing = await withClient(TARGET_DB, (c) => counts(c));
      console.log(`contents of ${TARGET_DB}: ${JSON.stringify(existing)}`);
      const populated = Object.values(existing).some((n) => n !== null && n > 0);
      console.log(populated
        ? `NOTE: ${TARGET_DB} already holds data. migrate will refuse without --approve-nonempty.`
        : `${TARGET_DB} is empty, so a migration is safe.`);
    }
  } finally {
    await client.end();
  }
}

async function provision() {
  const password = process.env.AIVEN_APP_PASSWORD;
  if (!password || password.length < 16) {
    console.error('AIVEN_APP_PASSWORD must be set to at least 16 characters (put it in the ignored env file).');
    process.exit(1);
  }
  const admin = await connect(new URL(sanitize(ADMIN_URL)).pathname.slice(1) || 'defaultdb');
  try {
    const dbs = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [TARGET_DB]);
    if (dbs.rowCount) {
      console.log(`database ${TARGET_DB} already exists; leaving it as it is`);
    } else {
      await admin.query(`CREATE DATABASE ${q(TARGET_DB)}`);
      console.log(`✔ created database ${TARGET_DB}`);
    }
    const role = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_USER]);
    // CREATE/ALTER ROLE are utility statements: PostgreSQL does not accept bind
    // parameters in them, so the password is escaped as a literal by the driver.
    const literal = admin.escapeLiteral(password);
    if (role.rowCount) {
      await admin.query(`ALTER ROLE ${q(APP_USER)} WITH LOGIN PASSWORD ${literal}`);
      console.log(`✔ updated the password for existing role ${APP_USER}`);
    } else {
      await admin.query(`CREATE ROLE ${q(APP_USER)} WITH LOGIN PASSWORD ${literal} NOSUPERUSER NOCREATEDB NOCREATEROLE`);
      console.log(`✔ created restricted role ${APP_USER}`);
    }
    await admin.query(`GRANT CONNECT ON DATABASE ${q(TARGET_DB)} TO ${q(APP_USER)}`);
    console.log(`✔ granted CONNECT on ${TARGET_DB}`);
  } finally {
    await admin.end();
  }
  await grant();
  wireTestEnv();
}

/**
 * Writes the restricted runtime connection string into .env.cloud-test, so the runtime
 * password never has to be copied by hand or shown on screen. Both files are git-ignored.
 */
function wireTestEnv(file = '.env.cloud-test') {
  const password = process.env.AIVEN_APP_PASSWORD;
  if (!password) return;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    console.log(`(${file} not found; skipping)`);
    return;
  }
  const admin = new URL(sanitize(ADMIN_URL));
  const runtime = new URL(`postgresql://${admin.host}`);
  runtime.username = encodeURIComponent(APP_USER);
  runtime.password = encodeURIComponent(password);
  runtime.pathname = `/${TARGET_DB}`;
  const line = `DATABASE_URL=${runtime.href}`;
  text = /^DATABASE_URL=.*$/m.test(text) ? text.replace(/^DATABASE_URL=.*$/m, line) : `${text}\n${line}`;
  writeFileSync(file, text, { mode: 0o600 });
  console.log(`✔ wrote the ${APP_USER} connection string into ${file} (value not shown)`);
}

/** Only what the application actually uses: DML on tables, sequence use, no DDL. */
async function grant() {
  await withClient(TARGET_DB, async (client) => {
    const statements = [
      `GRANT USAGE ON SCHEMA public TO ${q(APP_USER)}`,
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${q(APP_USER)}`,
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${q(APP_USER)}`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${q(APP_USER)}`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${q(APP_USER)}`,
      // The runtime role must not create objects.
      `REVOKE CREATE ON SCHEMA public FROM ${q(APP_USER)}`,
    ];
    for (const sql of statements) {
      try {
        await client.query(sql);
        console.log(`✔ ${sql.replace(/\s+/g, ' ').slice(0, 92)}`);
      } catch (err) {
        console.error(`✖ ${sql.replace(/\s+/g, ' ').slice(0, 92)}\n    ${err.message}`);
        throw err;
      }
    }
  });
}

async function migrate() {
  const localUrl = process.env.LOCAL_DATABASE_URL;
  if (!localUrl) {
    console.error('LOCAL_DATABASE_URL is not set (the local source database).');
    process.exit(1);
  }
  const approveNonEmpty = process.argv.includes('--approve-nonempty');

  // Refuse to overwrite a populated target unless that was explicitly approved.
  const existing = await withClient(TARGET_DB, (c) => counts(c));
  const populated = Object.values(existing).some((n) => n !== null && n > 0);
  if (populated && !approveNonEmpty) {
    console.error(`✖ ${TARGET_DB} already holds data: ${JSON.stringify(existing)}`);
    console.error('  Refusing to restore over it. Re-run with --approve-nonempty only if the owner approved that.');
    process.exit(1);
  }

  // Check the source for leftover synthetic records before copying anything.
  const src = new pg.Client({ connectionString: localUrl });
  await src.connect();
  const synthetic = await src.query("SELECT id, ref_code FROM inquiries WHERE name LIKE 'SYNTHETIC TEST%'");
  const srcCounts = await counts(src);
  const srcVersion = (await src.query('SHOW server_version')).rows[0].server_version;
  await src.end();
  console.log(`source PostgreSQL ${srcVersion}, contents ${JSON.stringify(srcCounts)}`);
  if (synthetic.rowCount) {
    console.log(`note: ${synthetic.rowCount} synthetic record(s) found in the source and will be removed after restore`);
  }

  const dumpFile = `${process.env.TEMP || '.'}/rb-aiven-migrate-${Date.now()}.dump`;
  const srcEnv = (() => {
    const u = new URL(localUrl);
    return {
      ...process.env,
      PGHOST: u.hostname,
      PGPORT: u.port || '5432',
      PGUSER: decodeURIComponent(u.username),
      PGPASSWORD: decodeURIComponent(u.password),
      PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
      PGSSLMODE: 'disable',
    };
  })();

  // --no-owner / --no-privileges: local roles and ownership must not be carried over.
  const dump = spawnSync('pg_dump', ['-Fc', '--no-owner', '--no-privileges', '-f', dumpFile], { env: srcEnv, encoding: 'utf8' });
  if (dump.status !== 0) {
    console.error('✖ pg_dump failed:', dump.stderr?.trim());
    process.exit(1);
  }
  console.log(`✔ dumped the local database to a temporary file`);

  const restore = spawnSync(
    'pg_restore',
    ['--exit-on-error', '--no-owner', '--no-privileges', '--single-transaction', '-d', TARGET_DB, dumpFile],
    { env: pgEnv(TARGET_DB), encoding: 'utf8' },
  );
  if (restore.status !== 0) {
    console.error('✖ pg_restore failed:', restore.stderr?.trim());
    console.error(`  The dump is still at: ${dumpFile}`);
    process.exit(1);
  }
  console.log('✔ restored into the Aiven target inside one transaction');

  // Remove synthetic records from the target and keep unverified social proof unpublished.
  await withClient(TARGET_DB, async (client) => {
    const del = await client.query("DELETE FROM inquiries WHERE name LIKE 'SYNTHETIC TEST%' RETURNING id");
    if (del.rowCount) console.log(`✔ removed ${del.rowCount} synthetic inquiry record(s) from the target`);
    const pub = await client.query(
      "SELECT key, value FROM settings WHERE key IN ('publish_testimonials','publish_stats') AND lower(trim(value)) = 'yes'",
    );
    if (pub.rowCount) {
      console.error(`✖ refusing to finish: ${pub.rows.map((r) => r.key).join(', ')} is set to yes but is unverified`);
      process.exit(1);
    }
    console.log('✔ testimonials and statistics remain unpublished');
  });

  await grant();
  await verify();
}

async function verify() {
  await withClient(TARGET_DB, async (client) => {
    console.log(`\n--- ${TARGET_DB} verification ---`);
    console.log(`server_version: ${(await client.query('SHOW server_version')).rows[0].server_version}`);
    console.log(`record counts: ${JSON.stringify(await counts(client))}`);
    const meta = await client.query(`
      SELECT
        (SELECT count(*)::int FROM pg_constraint con JOIN pg_class rel ON rel.oid = con.conrelid
           JOIN pg_namespace n ON n.oid = rel.relnamespace WHERE n.nspname = 'public') AS constraints,
        (SELECT count(*)::int FROM pg_indexes WHERE schemaname = 'public') AS indexes,
        (SELECT count(*)::int FROM pg_sequences WHERE schemaname = 'public') AS sequences`);
    console.log(`structure: ${JSON.stringify(meta.rows[0])}`);

    // Sequences must be ahead of the data, or the next insert collides.
    const seq = await client.query(`
      SELECT c.relname AS seq, s.last_value, pg_get_serial_sequence(t.relname, a.attname) AS owned
        FROM pg_class c
        JOIN pg_depend d ON d.objid = c.oid AND c.relkind = 'S'
        JOIN pg_class t ON t.oid = d.refobjid
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
        LEFT JOIN pg_sequences s ON s.sequencename = c.relname
       ORDER BY 1`);
    for (const r of seq.rows) console.log(`  sequence ${r.seq}: last_value=${r.last_value ?? 'unused'}`);

    const settings = await client.query(
      "SELECT count(*)::int n FROM settings WHERE key IN ('company_name_en','contact_email','phone','business_address','business_hours','publish_contacts')",
    );
    console.log(`approved business settings present: ${settings.rows[0].n}/6`);
    const admins = await client.query("SELECT count(*)::int n FROM admins WHERE password_hash LIKE 'scrypt$%'");
    console.log(`admin accounts with an intact scrypt hash: ${admins.rows[0].n}`);

    const privs = await client.query(
      `SELECT privilege_type FROM information_schema.table_privileges
        WHERE grantee = $1 AND table_schema = 'public' AND table_name = 'inquiries' ORDER BY 1`,
      [APP_USER],
    );
    console.log(`${APP_USER} privileges on inquiries: ${privs.rows.map((r) => r.privilege_type).join(', ') || '(none)'}`);
  });
}

const command = process.argv[2];
const commands = { inspect, provision, migrate, verify, grant, wireTestEnv };
if (!commands[command]) {
  console.error(`Usage: node --env-file=<ignored env file> scripts/aiven.mjs <${Object.keys(commands).join('|')}>`);
  process.exit(1);
}
try {
  await commands[command]();
} catch (err) {
  console.error(`✖ ${command} failed: ${err.message}`);
  process.exitCode = 1;
}
