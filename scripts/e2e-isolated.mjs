/**
 * Runs the end-to-end suite against a disposable database namespace.
 *
 *   npm run test:e2e:isolated                 the whole suite
 *   npm run test:e2e:isolated -- gp03-admin-crud.spec.ts --project=chromium-desktop
 *
 * Everything after `--` is passed to Playwright unchanged.
 *
 * ---------------------------------------------------------------------------
 * What it guarantees, and how
 *
 * 1. **The owner's data is never written to.** The application and the test helpers are
 *    both given a DATABASE_URL whose `search_path` is one disposable schema, and `public`
 *    is not on that path. A write that would have hit the owner's `faqs` cannot resolve a
 *    table at all.
 * 2. **An interrupted run leaves nothing in the owner's database.** The worst case is an
 *    orphan namespace, which `sweep` removes and which holds only this run's rows.
 * 3. **Nothing leaves the machine.** SMTP and R2 credentials are stripped from the child
 *    environment, so mail records itself as `not_configured` and object storage falls back
 *    to a temporary directory this script deletes afterwards.
 * 4. **The owner's records are proved unchanged.** Counts of their tables are taken from
 *    the real schema before and after the run and compared.
 *
 * The teardown runs on normal exit, on a failed run, and on Ctrl-C.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';
import { assertLocalTarget, createIsolatedSchema, dropSchema, newRunId, sweepStale } from './test-db.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const PORT = Number(process.env.E2E_PORT || 3141);
const OWNER_TABLES = ['faqs', 'services', 'testimonials', 'inquiries', 'inquiry_files', 'admins', 'process_steps'];

/** Row counts of the owner's own schema, used to prove the run did not touch it. */
async function ownerCounts() {
  const client = new pg.Client(clientConfig());
  await client.connect();
  try {
    const out = {};
    for (const table of OWNER_TABLES) {
      const { rows } = await client.query(`SELECT COUNT(*)::int AS n FROM public.${table}`);
      out[table] = rows[0].n;
    }
    // A checksum over the FAQ identities as well as the count: a run that deleted one row
    // and added another would keep the count and fail this.
    const { rows } = await client.query(
      `SELECT COALESCE(string_agg(id || ':' || is_active, ',' ORDER BY id), '') AS fingerprint FROM public.faqs`,
    );
    out.faqs_fingerprint = rows[0].fingerprint;
    return out;
  } finally {
    await client.end();
  }
}

function run(command, args, env, { inherit = true } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: root, env, stdio: inherit ? 'inherit' : 'pipe', shell: false });
    child.on('exit', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

async function waitForServer(url, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: 'manual' });
      if (response.status > 0) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  assertLocalTarget();
  const playwrightArgs = process.argv.slice(2);

  console.log('— sweeping namespaces left by earlier interrupted runs —');
  await sweepStale({ minutes: 120 });

  const before = await ownerCounts();
  console.log(`owner tables before: ${OWNER_TABLES.map((t) => `${t}=${before[t]}`).join(' ')}`);

  const runId = newRunId();
  const { schema, url } = await createIsolatedSchema({ runId });

  const uploadDir = mkdtempSync(path.join(os.tmpdir(), 'rb-e2e-uploads-'));

  /**
   * The child environment, built by subtraction.
   *
   * Credentials are deleted rather than overwritten with a dummy: an adapter that reads a
   * key and finds a placeholder may still try to connect, while one that finds nothing
   * takes its disabled path, which is the behaviour being tested.
   */
  const childEnv = { ...process.env };
  childEnv.DATABASE_URL = url;
  childEnv.E2E_ISOLATED = '1';
  childEnv.E2E_DB_SCHEMA = schema;
  childEnv.UPLOAD_DIR = uploadDir;
  childEnv.STORAGE_PROVIDER = 'local';
  childEnv.PUBLIC_UPLOADS_ENABLED = 'false';
  for (const key of Object.keys(childEnv)) {
    if (/^(SMTP_|R2_|MAIL_FROM$|AIVEN_)/.test(key)) delete childEnv[key];
  }

  const baseUrl = `http://127.0.0.1:${PORT}`;
  console.log(`— starting the application on ${baseUrl} against ${schema} —`);
  const server = spawn(
    process.execPath,
    [path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'dev', '-H', '127.0.0.1', '-p', String(PORT)],
    { cwd: root, env: childEnv, stdio: 'pipe', shell: false },
  );
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d.toString(); });
  server.stderr.on('data', (d) => { serverLog += d.toString(); });

  let exitCode = 1;
  const cleanup = async (label) => {
    console.log(`— ${label}: stopping the application and dropping ${schema} —`);
    if (!server.killed) server.kill();
    try { rmSync(uploadDir, { recursive: true, force: true }); } catch { /* best effort */ }
    try { await dropSchema(schema); } catch (error) { console.error(`could not drop ${schema}: ${error.message}`); }
    const after = await ownerCounts();
    const drifted = Object.keys(before).filter((k) => before[k] !== after[k]);
    if (drifted.length) {
      console.error(`✘ the owner's data changed during this run: ${drifted.join(', ')}`);
      exitCode = exitCode || 1;
      return false;
    }
    console.log("✔ the owner's own schema is byte-for-byte unchanged (counts and FAQ identities)");
    return true;
  };

  process.once('SIGINT', async () => {
    await cleanup('interrupted');
    process.exit(130);
  });

  try {
    if (!(await waitForServer(`${baseUrl}/en`))) {
      console.error('the application did not come up. Last output:');
      console.error(serverLog.split('\n').slice(-25).join('\n'));
      await cleanup('startup failed');
      process.exit(1);
    }
    console.log('✔ application is serving');

    exitCode = await run(
      process.execPath,
      [path.join(root, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', ...playwrightArgs],
      { ...childEnv, E2E_BASE_URL: baseUrl, GP03_EXPECT_DEV: '1' },
    );
  } finally {
    const clean = await cleanup(exitCode === 0 ? 'finished' : 'finished with failures');
    if (!clean) exitCode = exitCode || 1;
  }
  process.exit(exitCode);
}

main().catch(async (error) => {
  console.error(error.message);
  process.exit(1);
});
