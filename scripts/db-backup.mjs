/**
 * Private database backup, and a verified restore into a disposable database.
 *
 *   npm run db:backup              take a backup
 *   npm run db:backup -- --verify  take a backup, then restore it into a throwaway
 *                                  database, compare row counts, and drop it again
 *
 * The dump never lands in the repository. It goes to RB_BACKUP_DIR, or to
 * %LOCALAPPDATA%/ResearchAndBeyond-v2/db-backups (~/.research-and-beyond/db-backups on
 * anything else), and the path is printed so the owner knows where it is.
 *
 * Safety: this script refuses to run against anything but an explicitly local or
 * explicitly isolated database. A host outside the allow-list aborts before pg_dump is
 * invoked, so no production server is ever contacted. Set RB_DB_ISOLATED=1 only for a
 * database you have confirmed is disposable.
 *
 * Nothing here writes to the source database. The verify pass creates and drops a
 * separate database whose name is prefixed `rb_verify_`.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { sanitizeConnectionString, sslOptions } from './pg-config.mjs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function targetInfo() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }
  let url;
  try {
    url = new URL(sanitizeConnectionString(raw));
  } catch {
    console.error('DATABASE_URL is not a URL this script can read.');
    process.exit(1);
  }
  const host = url.hostname;
  const database = decodeURIComponent(url.pathname.slice(1));
  const isLocal = LOCAL_HOSTS.has(host);
  const declaredIsolated = process.env.RB_DB_ISOLATED === '1';
  return { url, host, port: url.port || '5432', database, isLocal, declaredIsolated };
}

function backupDir() {
  if (process.env.RB_BACKUP_DIR) return process.env.RB_BACKUP_DIR;
  const base =
    process.platform === 'win32' && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'ResearchAndBeyond-v2')
      : path.join(os.homedir(), '.research-and-beyond');
  return path.join(base, 'db-backups');
}

function run(command, args, { env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve({ out, err }) : reject(new Error(err.trim() || `${command} exited ${code}`))));
  });
}

/** Row counts for every table in the public schema, as a sorted "name=count" list. */
async function tableCounts(connectionString) {
  const client = new pg.Client({ connectionString, ssl: sslOptions(), connectionTimeoutMillis: 15000 });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
    );
    const counts = [];
    for (const { table_name: name } of rows) {
      const { rows: c } = await client.query(`SELECT count(*)::int AS n FROM "${name}"`);
      counts.push(`${name}=${c[0].n}`);
    }
    return counts;
  } finally {
    await client.end();
  }
}

const target = targetInfo();

if (!target.isLocal && !target.declaredIsolated) {
  console.error(
    `✖ Refusing to run. The database host is not local and RB_DB_ISOLATED is not set.\n` +
      `  Host: ${target.host}  Database: ${target.database}\n` +
      `  This script is for local and explicitly isolated databases only.`,
  );
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dir = backupDir();
mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${target.database}-${stamp}.dump`);

console.log(`Target   : ${target.host}:${target.port}/${target.database}${target.isLocal ? ' (local)' : ' (declared isolated)'}`);
console.log(`Backup to: ${file}`);

const pgEnv = { PGPASSWORD: decodeURIComponent(target.url.password || '') };
const base = ['-h', target.host, '-p', target.port, '-U', decodeURIComponent(target.url.username || '')];

try {
  // Custom format: compressed, and restorable with pg_restore into any database name.
  await run('pg_dump', [...base, '-d', target.database, '-Fc', '--no-owner', '--no-privileges', '-f', file], { env: pgEnv });
} catch (err) {
  console.error(`✖ pg_dump failed: ${err.message}`);
  process.exit(1);
}

const { size } = statSync(file);
console.log(`✔ Backup written (${(size / 1024).toFixed(1)} KiB).`);

if (!process.argv.includes('--verify')) {
  console.log('  Run with --verify to prove the dump restores.');
  process.exit(0);
}

// --- verified restore into a disposable database ---------------------------------
//
// Creating a database needs a role with CREATEDB, which the application's own role
// deliberately does not have. Supply a local maintenance connection string in
// RB_VERIFY_ADMIN_URL to enable this step. Without it the backup is still taken and
// only the restore proof is skipped — the script says so rather than letting an
// unverified dump look verified.
const adminRaw = process.env.RB_VERIFY_ADMIN_URL;
if (!adminRaw) {
  // Without a role that can create a database there is no way to prove the dump
  // restores. What can still be proved is that the archive is complete and readable:
  // pg_restore --list parses the whole table of contents and fails on a truncated or
  // corrupt file. That is a weaker claim, and it is reported as a weaker claim.
  let listed;
  try {
    const { out: toc } = await run('pg_restore', ['--list', file]);
    const entries = toc.split('\n').filter((line) => line && !line.startsWith(';'));
    listed = {
      entries: entries.length,
      tables: entries.filter((line) => / TABLE /.test(line)).length,
      data: entries.filter((line) => / TABLE DATA /.test(line)).length,
    };
  } catch {
    console.error('x The dump could not be read back by pg_restore --list. Treat it as unusable.');
    process.exit(1);
  }

  console.log(
    `\n✔ Archive readable: ${listed.entries} objects, ${listed.tables} table definitions, ` +
      `${listed.data} table data sections.`,
  );
  console.log(
    '! Restore verification skipped: RB_VERIFY_ADMIN_URL is not set, and the application\n' +
      `  role (${decodeURIComponent(target.url.username || '')}) cannot create a database.\n` +
      '  The archive parses, which is not the same as having been restored. To prove the\n' +
      '  restore, set RB_VERIFY_ADMIN_URL to a local maintenance connection string and run\n' +
      '  this again.',
  );
  process.exit(0);
}

let adminUrl;
try {
  adminUrl = new URL(sanitizeConnectionString(adminRaw));
} catch {
  console.error('x RB_VERIFY_ADMIN_URL is not a URL this script can read.');
  process.exit(1);
}
if (!LOCAL_HOSTS.has(adminUrl.hostname) && !target.declaredIsolated) {
  console.error('x RB_VERIFY_ADMIN_URL does not point at a local host. Refusing.');
  process.exit(1);
}

const adminEnv = { PGPASSWORD: decodeURIComponent(adminUrl.password || '') };
const adminBase = [
  '-h', adminUrl.hostname,
  '-p', adminUrl.port || '5432',
  '-U', decodeURIComponent(adminUrl.username || ''),
];

const scratch = `rb_verify_${Date.now().toString(36)}`;
const scratchUrl = new URL(adminUrl.href);
scratchUrl.pathname = `/${scratch}`;

console.log(`\nRestoring into a disposable database: ${scratch}`);
let created = false;
try {
  await run('createdb', [...adminBase, scratch], { env: adminEnv });
  created = true;
  // pg_restore reports benign notices on stderr; a non-zero exit is the real signal.
  await run('pg_restore', [...adminBase, '-d', scratch, '--no-owner', '--no-privileges', file], { env: adminEnv });

  const before = await tableCounts(sanitizeConnectionString(target.url.href));
  const after = await tableCounts(scratchUrl.href);
  const same = before.length === after.length && before.every((v, i) => v === after[i]);

  console.log(`  source  : ${before.join(' ')}`);
  console.log(`  restored: ${after.join(' ')}`);
  if (!same) {
    console.error('✖ Restored row counts do not match the source.');
    process.exitCode = 1;
  } else {
    console.log('✔ Restore verified: every table present with identical row counts.');
  }
} catch (err) {
  console.error(`✖ Restore verification failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  if (created) {
    try {
      await run('dropdb', [...adminBase, scratch], { env: adminEnv });
      console.log(`  Disposable database ${scratch} dropped.`);
    } catch (err) {
      console.error(`  Could not drop ${scratch}: ${err.message}. Drop it by hand.`);
    }
  }
}
