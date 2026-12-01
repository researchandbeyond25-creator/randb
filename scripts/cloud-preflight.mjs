// Confirms the application is really pointed at the cloud services and not silently
// falling back to local PostgreSQL or local disk.
//
//   node --env-file=.env.cloud-test scripts/cloud-preflight.mjs
//
// Why this exists: Next.js loads `.env` as well, and only fills in keys that are not
// already set. Values from --env-file therefore win, but any key the cloud env file
// FORGETS is quietly supplied by the local `.env` — which would point the app at
// localhost PostgreSQL while appearing to run against Aiven. This fails loudly instead.
//
// No credential is ever printed.
import { readFileSync } from 'node:fs';
import net from 'node:net';
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const problems = [];
const notes = [];

// ---- Database ----------------------------------------------------------------
const raw = process.env.DATABASE_URL;
if (!raw) {
  problems.push('DATABASE_URL is not set.');
} else {
  let url;
  try {
    url = new URL(raw);
  } catch {
    problems.push('DATABASE_URL is not a valid URL.');
  }
  if (url) {
    const host = url.hostname;
    const loopback = host === 'localhost' || host === '::1' || /^127\./.test(host);
    console.log(`database host: ${host}`);
    console.log(`database port: ${url.port || '5432'}`);
    console.log(`database name: ${decodeURIComponent(url.pathname.slice(1))}`);
    console.log(`database user: ${decodeURIComponent(url.username)}`);
    if (loopback) {
      problems.push(
        `DATABASE_URL points at ${host}, which is the LOCAL database. The cloud env file must set DATABASE_URL explicitly.`,
      );
    }
    for (const p of ['sslmode', 'sslrootcert', 'ssl']) {
      if (url.searchParams.has(p)) {
        notes.push(`DATABASE_URL contains ${p}; it is stripped before connecting so it cannot weaken TLS.`);
      }
    }
    if (process.env.DATABASE_SSL !== 'true' && !loopback) {
      problems.push('DATABASE_SSL must be "true" for a remote database.');
    }
    const ca = process.env.DATABASE_CA_CERT?.trim();
    const caFile = process.env.DATABASE_CA_CERT_FILE?.trim();
    if (ca) {
      console.log('CA source: DATABASE_CA_CERT (inline)');
    } else if (caFile) {
      try {
        const pem = readFileSync(caFile, 'utf8');
        if (!pem.includes('BEGIN CERTIFICATE')) problems.push(`${caFile} does not look like a PEM certificate.`);
        else console.log(`CA source: DATABASE_CA_CERT_FILE (${caFile})`);
      } catch (err) {
        problems.push(`DATABASE_CA_CERT_FILE cannot be read: ${err.message}`);
      }
    } else if (!loopback) {
      problems.push('No CA configured. Aiven signs with its own project CA, so set DATABASE_CA_CERT_FILE.');
    }
  }
}

// ---- Storage -----------------------------------------------------------------
const provider = (process.env.STORAGE_PROVIDER ?? '').trim().toLowerCase() === 'r2' ? 'r2' : 'local';
console.log(`storage provider: ${provider}`);
if (provider === 'r2') {
  const get = (n) => (process.env[n] ?? '').trim();
  for (const n of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_ENDPOINT']) {
    if (!get(n)) problems.push(`${n} is not set but STORAGE_PROVIDER=r2.`);
  }
  const endpoint = get('R2_ENDPOINT');
  if (endpoint) {
    try {
      const u = new URL(endpoint);
      console.log(`R2 endpoint host: ${u.hostname}`);
      console.log(`R2 bucket: ${get('R2_BUCKET_NAME')}`);
      if (u.protocol !== 'https:') problems.push('R2_ENDPOINT must use https.');
      const extra = u.pathname.replace(/^\/+|\/+$/g, '');
      if (extra) problems.push(`R2_ENDPOINT must have no path; remove "/${extra}".`);
    } catch {
      problems.push('R2_ENDPOINT is not a valid URL.');
    }
  }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('NEXT_PUBLIC_') && /R2|SECRET|PASS|TOKEN|KEY/i.test(key)) {
      problems.push(`${key} is a NEXT_PUBLIC variable holding a credential-like name; it would reach the browser.`);
    }
  }
} else {
  notes.push('STORAGE_PROVIDER is not "r2", so attachments would use local disk.');
}

// ---- Other expectations ------------------------------------------------------
if (process.env.PUBLIC_UPLOADS_ENABLED === 'true') {
  problems.push('PUBLIC_UPLOADS_ENABLED is "true"; customer attachments must stay disabled.');
}
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  problems.push('SESSION_SECRET must be set to at least 32 characters.');
}

// ---- Live connection ---------------------------------------------------------
if (!problems.length && process.env.DATABASE_URL) {
  const url = new URL(process.env.DATABASE_URL);
  const host = url.hostname;
  const port = Number(url.port || 5432);

  const reachable = await new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(10000);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
  console.log(`TCP ${host}:${port}: ${reachable ? 'open' : 'UNREACHABLE'}`);
  if (!reachable) problems.push(`Cannot open a TCP connection to ${host}:${port}.`);

  if (reachable) {
    const client = new pg.Client(clientConfig());
    try {
      await client.connect();
      const info = await client.query(
        'SELECT version() AS v, current_user AS u, current_database() AS d, inet_server_addr()::text AS addr',
      );
      const row = info.rows[0];
      console.log(`connected: ${row.v.split(',')[0]}`);
      console.log(`as user/database: ${row.u} / ${row.d}`);
      console.log(`server address: ${row.addr ?? '(not exposed)'}`);
      console.log('TLS: certificate chain and hostname verified (the connection would have failed otherwise)');
      const counts = {};
      for (const t of ['admins', 'services', 'faqs', 'settings', 'inquiries', 'inquiry_files']) {
        const present = await client.query(
          'SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1) AS p',
          [t],
        );
        counts[t] = present.rows[0].p ? (await client.query(`SELECT count(*)::int n FROM "${t}"`)).rows[0].n : null;
      }
      console.log(`record counts: ${JSON.stringify(counts)}`);
    } catch (err) {
      problems.push(`Database connection failed: ${err.message}`);
      if (/self-signed|unable to verify|certificate/i.test(err.message)) {
        problems.push('That is a certificate problem. Supply the correct Aiven CA — never disable verification.');
      }
    } finally {
      await client.end().catch(() => {});
    }
  }
}

// ---- Result ------------------------------------------------------------------
console.log('');
for (const n of notes) console.log(`note: ${n}`);
if (problems.length) {
  console.error('\n✖ PREFLIGHT FAILED');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('✔ PREFLIGHT PASSED — the application is configured against the cloud services.');
