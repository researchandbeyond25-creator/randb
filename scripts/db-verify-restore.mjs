/**
 * Prove a backup restores, without any administrative credential.
 *
 *   npm run db:verify-restore              use the newest dump in the backup directory
 *   npm run db:verify-restore -- <file>    use a specific dump
 *
 * Why this exists. Proving a dump restores needs a database to restore into, and
 * creating one needs a role with CREATEDB. The application role deliberately has
 * neither CREATEDB nor SUPERUSER, and granting it either to make a test pass would be
 * exactly the wrong trade. The alternative is not a second database inside the
 * application's cluster — it is a **whole throwaway cluster**, created here with
 * `initdb`, started on a loopback-only port, restored into, inspected, then stopped and
 * deleted.
 *
 * That is stronger isolation than the original plan, not weaker: the verification
 * database cannot share a cluster, a role, a tablespace or a connection with the
 * development database, because the cluster did not exist until this script ran and
 * does not exist after it finishes.
 *
 * Safety properties:
 *
 *  - **The source database is never contacted.** This script reads a dump file. It
 *    takes no DATABASE_URL connection at all.
 *  - **No credential is involved.** The throwaway cluster is created with trust
 *    authentication and bound to 127.0.0.1 on a port nobody else is using. It holds a
 *    copy of local development data and is destroyed at the end.
 *  - **The data directory is created, and must not already exist.** The script refuses
 *    to reuse a directory, so it can never delete something it did not make.
 *  - **Teardown always runs**, including on failure, and removes only the directory
 *    this run created.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

/**
 * 27 after migration 0001, plus `process_steps` from 0002 = 28. Migration 0003 adds a
 * column, not a table, so it does not move this number. Migration 0004 adds four —
 * `lead_activities`, `lead_tasks`, `lead_attribution`, `lead_notifications` — making 32.
 *
 * GP-06 adds eleven, making 43: `consent_policies`, `consent_records`, `consent_settings`
 * from 0005; `analytics_event_types`, `visitors`, `visitor_sessions`, `analytics_events`,
 * `lead_visitors` from 0006; `marketing_integrations`, `marketing_deliveries`,
 * `campaign_links` from 0007. 0006 also adds columns to `lead_attribution`, which does not
 * move this number.
 *
 * GP-07 adds fifteen, making 58: `admin_roles`, `admin_permissions`,
 * `admin_role_permissions`, `admin_audit_log` from 0008; `email_templates`,
 * `email_template_revisions`, `lead_communications`, `admin_notifications`,
 * `admin_notification_reads` from 0009; `seo_defaults`, `seo_pages`, `url_redirects`,
 * `url_redirect_revisions` from 0010; `rate_limit_buckets`, `retention_policies` from 0011.
 * 0010 also adds columns to the four entity tables and 0012 widens one CHECK, neither of
 * which moves this number.
 *
 * Kept as an explicit constant rather than read from the dump: the point is to notice when
 * a restore produces a different schema from the one this release expects, and a
 * self-derived figure could not notice anything.
 */
const EXPECTED_TABLES = 58;

function backupDir() {
  if (process.env.RB_BACKUP_DIR) return process.env.RB_BACKUP_DIR;
  const base =
    process.platform === 'win32' && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'ResearchAndBeyond-v2')
      : path.join(os.homedir(), '.research-and-beyond');
  return path.join(base, 'db-backups');
}

function newestDump() {
  const dir = backupDir();
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.dump'))
    .map((f) => ({ file: path.join(dir, f), mtime: statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files.length ? files[0].file : null;
}

/**
 * `quiet` discards the child's output handles instead of piping them.
 *
 * It exists for `pg_ctl start`. On Windows the server it launches inherits whatever
 * stdout and stderr `pg_ctl` was given and holds them for its entire life, so a piped
 * handle never reaches end-of-file and Node's 'close' never fires: the script hangs
 * forever with a perfectly healthy cluster running beside it. The server's own output
 * is already going to the file named by `-l`, so discarding the handles loses nothing,
 * and waiting on 'exit' rather than 'close' waits on the process rather than on pipes
 * the process has handed to its child.
 */
function run(command, args, { env, cwd, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...env },
      cwd,
      stdio: quiet ? 'ignore' : ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    if (!quiet) {
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
    }
    child.on('error', reject);
    child.on(quiet ? 'exit' : 'close', (code) =>
      code === 0 ? resolve({ out, err }) : reject(new Error(err.trim() || `${command} exited ${code}`)),
    );
  });
}

/** A port nothing is listening on, so the throwaway cluster cannot collide. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForReady(port, dataDir, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    try {
      await run('pg_isready', ['-h', '127.0.0.1', '-p', String(port), '-q']);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`the throwaway cluster at ${dataDir} never became ready`);
}

const dumpFile = process.argv[2] || newestDump();
if (!dumpFile) {
  console.error('✖ No dump found. Run `npm run db:backup` first, or pass a path.');
  process.exit(1);
}
if (!existsSync(dumpFile)) {
  console.error(`✖ No such dump: ${dumpFile}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const root = path.join(os.tmpdir(), `rb-verify-${stamp}`);
if (existsSync(root)) {
  console.error(`✖ ${root} already exists. Refusing to reuse a directory this run did not create.`);
  process.exit(1);
}

const dataDir = path.join(root, 'data');
const DB = 'rb_verify';
const ROLE = 'rb_verify_owner';
let started = false;
let failures = 0;

const ok = (label, detail = '') => console.log(`  ✔ ${label}${detail ? ` — ${detail}` : ''}`);
const bad = (label, detail = '') => {
  failures++;
  console.log(`  ✖ ${label}${detail ? ` — ${detail}` : ''}`);
};

console.log(`Dump      : ${dumpFile} (${(statSync(dumpFile).size / 1024).toFixed(1)} KiB)`);
console.log(`Scratch   : ${root}`);
console.log('Source DB : not contacted — this script reads the dump only.\n');

let port;
try {
  // --- 1. a cluster that did not exist a moment ago ------------------------------
  mkdirSync(root, { recursive: true });
  const pwFile = path.join(root, 'initdb.noop');
  writeFileSync(pwFile, '', { mode: 0o600 });
  await run('initdb', [
    '-D', dataDir,
    '-U', ROLE,
    '-A', 'trust',
    '--encoding=UTF8',
    '--no-sync',
  ]);
  ok('throwaway cluster created', 'trust auth, loopback only, no credential involved');

  port = await freePort();
  await run('pg_ctl', [
    '-D', dataDir,
    '-o', `-p ${port} -h 127.0.0.1 -c listen_addresses=127.0.0.1 -c fsync=off -c full_page_writes=off`,
    '-l', path.join(root, 'server.log'),
    'start',
  ], { quiet: true });
  started = true;
  await waitForReady(port, dataDir);
  ok('cluster started', `127.0.0.1:${port}`);

  const base = ['-h', '127.0.0.1', '-p', String(port), '-U', ROLE];
  await run('createdb', [...base, DB]);
  ok('disposable database created', DB);

  // --- 2. the restore -----------------------------------------------------------
  // --no-owner / --no-privileges because the source roles do not exist here. That is
  // the point of a throwaway cluster, and it does not weaken what is being proved:
  // the schema, the constraints and the rows all have to arrive.
  const restore = await run('pg_restore', [
    ...base, '-d', DB, '--no-owner', '--no-privileges', '--exit-on-error', dumpFile,
  ]);
  ok('pg_restore completed without error', restore.err.trim() ? 'with notices' : 'no notices');

  // --- 3. what arrived ----------------------------------------------------------
  const url = `postgresql://${ROLE}@127.0.0.1:${port}/${DB}`;
  const client = new pg.Client({ connectionString: url, ssl: false, connectionTimeoutMillis: 15000 });
  await client.connect();

  const one = async (sql, params = []) => (await client.query(sql, params)).rows[0];
  const all = async (sql, params = []) => (await client.query(sql, params)).rows;

  const tables = await all(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`,
  );
  if (tables.length === EXPECTED_TABLES) ok('tables', `${tables.length}`);
  else bad('tables', `expected ${EXPECTED_TABLES}, found ${tables.length}`);

  const views = await all(
    `SELECT table_name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name`,
  );
  const viewNames = views.map((v) => v.table_name);
  if (['media_usage', 'published_media'].every((v) => viewNames.includes(v))) ok('views', viewNames.join(', '));
  else bad('views', `missing one of media_usage, published_media — found ${viewNames.join(', ') || 'none'}`);

  // Views must be queryable, not merely present: a view whose dependencies restored in
  // the wrong order exists and then fails on first use.
  for (const v of viewNames) {
    try {
      await client.query(`SELECT count(*) FROM "${v}"`);
      ok(`view ${v} is queryable`);
    } catch (err) {
      bad(`view ${v} is queryable`, err.message.split('\n')[0]);
    }
  }

  const constraints = await all(
    `SELECT contype, count(*)::int AS n FROM pg_constraint c
       JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname='public' GROUP BY contype ORDER BY contype`,
  );
  const byType = Object.fromEntries(constraints.map((c) => [c.contype, c.n]));
  if (byType.p > 0 && byType.f > 0 && byType.c > 0) ok('constraints', `${byType.p} primary key, ${byType.f} foreign key, ${byType.u ?? 0} unique, ${byType.c} check`);
  else bad('constraints', JSON.stringify(byType));

  const indexes = await one(
    `SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname='public'`,
  );
  if (indexes.n > 0) ok('indexes', `${indexes.n}`);
  else bad('indexes', 'none');

  const sequences = await all(
    `SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public'`,
  );
  if (sequences.length > 0) ok('sequences', `${sequences.length}`);
  else bad('sequences', 'none');

  // A restored sequence that was not advanced hands out an id that already exists, and
  // the first insert after a restore fails on the primary key. This is the check that
  // catches it.
  let sequenceDrift = [];
  for (const { sequence_name: seq } of sequences) {
    const owner = await one(
      `SELECT c.relname AS tbl, a.attname AS col
         FROM pg_class s
         JOIN pg_depend d ON d.objid = s.oid AND d.deptype = 'a'
         JOIN pg_class c ON c.oid = d.refobjid
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = d.refobjsubid
        WHERE s.relname = $1`,
      [seq],
    );
    if (!owner) continue;
    const { last } = await one(`SELECT COALESCE(max("${owner.col}"), 0)::bigint AS last FROM "${owner.tbl}"`);
    const { nextval } = await one(`SELECT last_value AS nextval FROM "${seq}"`);
    if (Number(nextval) < Number(last)) sequenceDrift.push(`${seq} at ${nextval} but ${owner.tbl} reaches ${last}`);
  }
  if (sequenceDrift.length === 0) ok('sequence positions', 'every sequence is at or past its table’s maximum id');
  else bad('sequence positions', sequenceDrift.join('; '));

  // --- 4. the content -----------------------------------------------------------
  const counts = [];
  for (const { table_name: name } of tables) {
    const { n } = await one(`SELECT count(*)::int AS n FROM "${name}"`);
    counts.push([name, n]);
  }
  console.log(`\n  Row counts: ${counts.map(([k, v]) => `${k}=${v}`).join(' ')}\n`);

  const services = await one(`SELECT count(*)::int AS n FROM services`);
  if (services.n > 0) ok('services restored', `${services.n}`);
  else bad('services restored', '0');

  // GP-04A-R: migration 0003 adds a column and a constraint rather than a table, so
  // the table count above cannot see it. A restore that silently dropped either would
  // produce a database the Media Library cannot write to, which is worth catching here
  // rather than on the owner's first upload after a recovery.
  const derivatives = await one(
    `SELECT count(*)::int AS col
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'media_assets'
        AND column_name = 'derivatives' AND data_type = 'jsonb'`,
  );
  const derivativesCheck = await one(
    `SELECT count(*)::int AS con
       FROM pg_constraint
      WHERE conrelid = 'public.media_assets'::regclass
        AND conname = 'media_assets_derivatives_is_array'`,
  );
  if (derivatives.col === 1 && derivativesCheck.con === 1) {
    ok('media rendition column', 'media_assets.derivatives jsonb, array-only constraint present');
  } else {
    bad(
      'media rendition column',
      `column=${derivatives.col} constraint=${derivativesCheck.con} (migration 0003 did not survive)`,
    );
  }

  // The steps migration 0002 moved out of the dictionary have to come back as rows.
  const steps = await one(
    `SELECT count(*)::int AS n,
            count(*) FILTER (WHERE published_snapshot IS NOT NULL)::int AS published
       FROM process_steps`,
  );
  if (steps.n > 0 && steps.published === steps.n) {
    ok('process steps restored', `${steps.n}, all published`);
  } else {
    bad('process steps restored', `${steps.n} rows, ${steps.published} with a snapshot`);
  }

  const snaps = await one(
    `SELECT count(*)::int AS n FROM services WHERE is_active AND published_snapshot IS NOT NULL`,
  );
  const active = await one(`SELECT count(*)::int AS n FROM services WHERE is_active`);
  if (snaps.n === active.n && active.n > 0) ok('published snapshots intact', `${snaps.n} of ${active.n} active services`);
  else bad('published snapshots intact', `${snaps.n} snapshots for ${active.n} active services`);

  // A snapshot has to be usable JSON holding the row's own fields, not merely non-null.
  const sample = await one(
    `SELECT title, published_snapshot->>'title' AS snap_title,
            published_snapshot ? 'published_snapshot' AS nested
       FROM services WHERE published_snapshot IS NOT NULL ORDER BY id LIMIT 1`,
  );
  if (!sample) bad('representative snapshot readable', 'no snapshot to read');
  else if (sample.nested) bad('snapshot is not self-nested', 'the snapshot contains a snapshot');
  else if (sample.snap_title && sample.snap_title === sample.title)
    ok('representative snapshot readable', `title matches the live row (“${String(sample.title).slice(0, 40)}…”)`);
  else bad('representative snapshot readable', `live “${sample.title}” vs snapshot “${sample.snap_title}”`);

  const faqs = await one(`SELECT count(*)::int AS n FROM faqs`);
  const tms = await one(`SELECT count(*)::int AS n FROM testimonials`);
  const inq = await one(`SELECT count(*)::int AS n FROM inquiries`);
  ok('representative content', `${faqs.n} faqs, ${tms.n} testimonials, ${inq.n} inquiries`);

  // GP-07.6: the authorization and audit structures are the part of this schema whose
  // loss would be silent — a restored copy missing the owner guard still starts, still
  // serves, and only fails the day somebody demotes the last owner. So they are checked
  // by name rather than inferred from the table count.
  const owners = await one(
    `SELECT count(*)::int AS roles,
            count(*) FILTER (WHERE is_owner)::int AS owner_roles
       FROM admin_roles`,
  );
  const ownerAdmins = await one(
    `SELECT count(*)::int AS n
       FROM admins a JOIN admin_roles r ON r.id = a.role_id
      WHERE r.is_owner AND a.disabled_at IS NULL`,
  );
  if (owners.owner_roles === 1 && ownerAdmins.n >= 1) {
    ok('owner role restored', `${owners.roles} roles, exactly 1 owner role, ${ownerAdmins.n} active owner`);
  } else {
    bad('owner role restored', `${owners.owner_roles} owner role(s), ${ownerAdmins.n} active owner(s)`);
  }

  const perms = await one(
    `SELECT (SELECT count(*)::int FROM admin_permissions) AS permissions,
            (SELECT count(*)::int FROM admin_role_permissions) AS grants`,
  );
  if (perms.permissions > 0 && perms.grants > 0) {
    ok('permission registry restored', `${perms.permissions} permissions, ${perms.grants} role grants`);
  } else {
    bad('permission registry restored', `${perms.permissions} permissions, ${perms.grants} grants`);
  }

  const guards = await all(
    `SELECT tgname FROM pg_trigger
      WHERE NOT tgisinternal
        AND tgname IN ('admins_last_owner_guard', 'admin_roles_owner_guard',
                       'admin_audit_no_update', 'admin_audit_no_delete')
      ORDER BY tgname`,
  );
  if (guards.length === 4) {
    ok('authorization guards restored', guards.map((g) => g.tgname).join(', '));
  } else {
    bad('authorization guards restored', `found ${guards.length} of 4: ${guards.map((g) => g.tgname).join(', ') || 'none'}`);
  }

  // The audit table must still refuse an UPDATE in the restored copy. Proving it costs
  // one rejected statement inside a transaction that is rolled back either way, so the
  // restored data is left exactly as the dump had it.
  const auditRows = await one(`SELECT count(*)::int AS n FROM admin_audit_log`);
  if (auditRows.n === 0) {
    ok('audit trail append-only', 'no rows to attempt an update on; the two guard triggers above are present');
  } else {
    let refused = false;
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE admin_audit_log SET action = action WHERE id = (SELECT min(id) FROM admin_audit_log)`);
    } catch {
      refused = true;
    } finally {
      await client.query('ROLLBACK');
    }
    if (refused) ok('audit trail append-only', 'an UPDATE against the restored audit log was refused');
    else bad('audit trail append-only', 'the restored audit log accepted an UPDATE');
  }

  // A representative reporting query: the same shape the GP-07 report screens run — a
  // bounded, grouped read over the lead tables. It is checked for being answerable, not
  // for a particular number, because a restored copy legitimately holds whatever the
  // dump held.
  try {
    const report = await all(
      `SELECT COALESCE(i.stage, 'unknown') AS stage, count(*)::int AS n
         FROM inquiries i
        WHERE i.created_at >= now() - interval '400 days'
        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 20`,
    );
    const seo = await one(`SELECT count(*)::int AS n FROM seo_pages WHERE in_sitemap AND NOT noindex`);
    ok(
      'representative reporting query',
      `lead stages answerable (${report.map((r) => `${r.stage}=${r.n}`).join(', ') || 'no rows in window'}), ${seo.n} sitemap-eligible seo_pages`,
    );
  } catch (err) {
    bad('representative reporting query', err.message.split('\n')[0]);
  }

  const mig = await all(`SELECT version, name, checksum FROM schema_migrations ORDER BY version`);
  if (mig.length > 0) ok('migration history restored', mig.map((m) => `${m.version}:${m.name}@${m.checksum}`).join(', '));
  else bad('migration history restored', 'schema_migrations is empty');

  await client.end();

  // --- 5. repeat-run safety -----------------------------------------------------
  // The real question is not "does the file parse" but "is applying it again a no-op".
  // Running the migrator against the restored copy answers it without touching the
  // development database.
  try {
    const migrate = await run('node', ['scripts/migrate.mjs'], {
      env: {
        DATABASE_URL: url,
        DATABASE_SSL: 'false',
        DATABASE_CA_CERT: '',
        DATABASE_CA_CERT_FILE: '',
      },
    });
    const text = `${migrate.out}${migrate.err}`;
    const noPending = /No pending migrations|Database is up to date/.test(text);
    const noDrift = !/drift|checksum mismatch/i.test(text);
    if (noPending && noDrift) ok('migration repeat run is a no-op', 'no pending work, no checksum drift');
    else bad('migration repeat run is a no-op', text.trim().split('\n').slice(-3).join(' | '));
  } catch (err) {
    bad('migration repeat run is a no-op', err.message.split('\n')[0]);
  }

  console.log(`\n${failures === 0 ? '✔' : '✖'} ${failures === 0 ? 'Restore verified.' : `${failures} check(s) failed.`}`);
  if (failures === 0) {
    console.log(`  The dump restores into an empty cluster and the result is a working database.`);
    console.log(`  To run the application against this copy before teardown, use:`);
    console.log(`    DATABASE_URL=${url} DATABASE_SSL=false npm start`);
  }
} catch (err) {
  failures++;
  console.error(`\n✖ ${err.message}`);
} finally {
  // --- 6. teardown, always ------------------------------------------------------
  if (started) {
    try {
      await run('pg_ctl', ['-D', dataDir, '-m', 'immediate', 'stop'], { quiet: true });
      console.log('  ✔ throwaway cluster stopped');
    } catch (err) {
      console.error(`  ! the throwaway cluster did not stop cleanly: ${err.message.split('\n')[0]}`);
      console.error(`    Stop it by hand: pg_ctl -D "${dataDir}" -m immediate stop`);
    }
  }
  // Only the directory this run created, and only if it is the one we made.
  if (root.includes('rb-verify-') && existsSync(root)) {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      console.log('  ✔ disposable cluster removed');
    } catch (err) {
      console.error(`  ! could not remove ${root}: ${err.message}`);
    }
  }
}

process.exit(failures === 0 ? 0 : 1);
