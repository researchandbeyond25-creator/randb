/**
 * Database migrations.
 *
 *   npm run db:migrate            apply the baseline, then every pending migration
 *   npm run db:migrate -- --status  show what is applied and what is pending, write nothing
 *
 * How it works, and why it is shaped this way:
 *
 *   `db/schema.sql` stays the baseline. It is idempotent by construction (every
 *   statement is CREATE ... IF NOT EXISTS or an ALTER guarded the same way) and it
 *   created every table that existed before GP-04, so it is applied unconditionally on
 *   every run exactly as it always was. Nothing about the old behaviour changed.
 *
 *   `db/migrations/NNNN-name.sql` are the versioned additions. Each runs once, inside a
 *   transaction, and is recorded in `schema_migrations` with a checksum of its text. A
 *   file that changes after it was applied is reported rather than silently re-run,
 *   because a changed migration means the database and the repository disagree.
 *
 * This replaces nothing: there was one mechanism before and there is one now. Migrations
 * are additive — no migration in this project drops a table or a column.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const statusOnly = process.argv.includes('--status');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const LEDGER = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version     TEXT        PRIMARY KEY,
    name        TEXT        NOT NULL,
    checksum    TEXT        NOT NULL,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`;

/** Migration files, in version order. `0012-products.sql` → version `0012`. */
async function loadMigrations() {
  const dir = path.join(root, 'db', 'migrations');
  let names;
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const files = names.filter((n) => n.endsWith('.sql')).sort();
  const out = [];
  for (const file of files) {
    const match = /^(\d+)[-_](.+)\.sql$/.exec(file);
    if (!match) {
      console.error(`✖ ${file} is not named NNNN-description.sql`);
      process.exit(1);
    }
    const sql = await readFile(path.join(dir, file), 'utf8');
    out.push({
      version: match[1],
      name: match[2],
      file,
      sql,
      checksum: createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16),
    });
  }
  return out;
}

const client = new pg.Client(clientConfig());
let failed = false;

try {
  await client.connect();
  await client.query(LEDGER);

  const migrations = await loadMigrations();
  const { rows } = await client.query('SELECT version, name, checksum, applied_at FROM schema_migrations');
  const applied = new Map(rows.map((r) => [r.version, r]));

  // A migration whose text changed after it ran is a disagreement between the database
  // and the repository. Report it; never re-run it and never ignore it.
  const drifted = migrations.filter((m) => applied.has(m.version) && applied.get(m.version).checksum !== m.checksum);
  const pending = migrations.filter((m) => !applied.has(m.version));

  if (statusOnly) {
    console.log(`Baseline : db/schema.sql (idempotent, applied on every migrate run)`);
    console.log(`Applied  : ${applied.size}`);
    for (const m of migrations) {
      const row = applied.get(m.version);
      const mark = row ? (row.checksum === m.checksum ? '✔' : '!') : '·';
      const when = row ? new Date(row.applied_at).toISOString().slice(0, 19).replace('T', ' ') : 'pending';
      console.log(`  ${mark} ${m.version}  ${m.name.padEnd(34)} ${when}`);
    }
    if (drifted.length) {
      console.log(`\n! ${drifted.length} applied migration(s) differ from the file on disk.`);
      process.exitCode = 1;
    }
    if (!migrations.length) console.log('  (no versioned migrations yet)');
    process.exit(process.exitCode ?? 0);
  }

  if (drifted.length) {
    console.error('✖ These applied migrations no longer match their file:');
    for (const m of drifted) console.error(`    ${m.file}`);
    console.error('  Add a new migration instead of editing an applied one.');
    process.exit(1);
  }

  // 1. The baseline. Unchanged behaviour: idempotent, every run.
  const baseline = await readFile(path.join(root, 'db', 'schema.sql'), 'utf8');
  await client.query(baseline);
  console.log('✔ Baseline schema is up to date.');

  // 2. Pending versioned migrations, one transaction each.
  if (!pending.length) {
    console.log('✔ No pending migrations.');
  }
  for (const m of pending) {
    process.stdout.write(`  … ${m.version} ${m.name} `);
    try {
      await client.query('BEGIN');
      await client.query(m.sql);
      await client.query('INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)', [
        m.version,
        m.name,
        m.checksum,
      ]);
      await client.query('COMMIT');
      console.log('applied');
    } catch (err) {
      await client.query('ROLLBACK');
      console.log('FAILED');
      console.error(`✖ ${m.file}: ${err.message}`);
      failed = true;
      break;
    }
  }

  if (!failed) console.log('✔ Database is up to date.');
} catch (err) {
  console.error('✖ Migration failed:', err.message);
  failed = true;
} finally {
  await client.end();
}

if (failed) process.exitCode = 1;
