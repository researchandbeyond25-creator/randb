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

// ---- GP-07.5: request handling, delivery and release gates -------------------
//
// Everything below is a configuration check. No credential value is printed, nothing is
// rotated, and nothing is sent. A check that cannot be settled from the environment says
// so rather than guessing: "unverified" is a real result here.

const isProduction = (process.env.NODE_ENV ?? '') === 'production';

// Cookies. `COOKIE_SECURE` must be on for a session cookie travelling over the internet.
if (process.env.COOKIE_SECURE !== 'true') {
  problems.push('COOKIE_SECURE must be "true" in production, or the admin session cookie may be sent over plain HTTP.');
} else {
  console.log('cookies: Secure attribute enabled');
}

// Trusted ingress. Without it every request reads as `unknown` and the per-IP rate limits
// collapse into one shared bucket — safe, but much blunter than intended.
const ingressHeader = (process.env.TRUSTED_CLIENT_IP_HEADER ?? '').trim();
if (!ingressHeader) {
  problems.push(
    'TRUSTED_CLIENT_IP_HEADER is not set. Behind Hostinger\'s proxy the client address is unreadable without it, ' +
      'so per-IP rate limiting cannot distinguish callers. Set it to the header the proxy actually writes.',
  );
} else {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? '1');
  console.log(`trusted ingress header: ${ingressHeader.toLowerCase()} (${Number.isInteger(hops) && hops >= 1 ? hops : 1} hop)`);
  notes.push(
    'The hop count is a claim about the deployment, not something this script can verify. Confirm it against a real ' +
      'request on the server before trusting any per-IP figure.',
  );
}

// Public site URL. A mismatch here produces wrong canonicals, wrong sitemap entries and
// wrong links in notification emails.
const siteUrl = (process.env.SITE_URL ?? '').trim();
if (!siteUrl) {
  problems.push('SITE_URL is not set; canonical URLs, the sitemap and email links would be built from a guess.');
} else {
  try {
    const u = new URL(siteUrl);
    console.log(`site URL: ${u.origin}`);
    if (u.protocol !== 'https:') problems.push('SITE_URL must use https in production.');
    if (/localhost|127\.|::1/.test(u.hostname)) problems.push(`SITE_URL points at ${u.hostname}, which is local.`);
    if (u.pathname !== '/') problems.push('SITE_URL must have no path.');
  } catch {
    problems.push('SITE_URL is not a valid URL.');
  }
}

// Mail. Configured or not is a fact; whether a message reaches an inbox is not knowable
// from here and is never claimed.
const smtpHost = (process.env.SMTP_HOST ?? '').trim();
if (!smtpHost) {
  notes.push('SMTP is not configured. Notifications and any individual send will record "not configured" rather than failing silently.');
} else {
  const port = Number(process.env.SMTP_PORT ?? '0');
  console.log(`SMTP host: ${smtpHost} (port ${port || 'unset'}, secure=${process.env.SMTP_SECURE ?? 'unset'})`);
  if (!port) problems.push('SMTP_PORT is not set.');
  if (port === 25) notes.push('Port 25 is usually blocked and unauthenticated; 465 or 587 is expected.');
  if (!(process.env.SMTP_USER ?? '').trim()) problems.push('SMTP_USER is not set but SMTP_HOST is.');
  if (!(process.env.SMTP_PASS ?? '').length) problems.push('SMTP_PASS is not set but SMTP_HOST is.');
  if (!(process.env.MAIL_FROM ?? '').trim()) problems.push('MAIL_FROM is not set; the sender address would be a guess.');
  notes.push('SMTP acceptance is not inbox delivery. This script does not connect to the mail server.');
}

// Marketing guards. Live delivery is opt-in and must stay off until the owner activates it.
const liveDelivery = (process.env.MARKETING_LIVE_DELIVERY ?? '').trim();
console.log(`marketing live delivery: ${liveDelivery === 'enabled' ? 'ENABLED' : 'disabled (mock transport)'}`);
if (liveDelivery === 'enabled') {
  notes.push(
    'MARKETING_LIVE_DELIVERY is enabled: server-side advertising deliveries would leave this machine. That is a ' +
      'deliberate activation step and must not be set before the owner authorizes it.',
  );
}

// Logging. A production process that prints request bodies or query values is a data leak.
if ((process.env.DEBUG ?? '').trim()) {
  problems.push('DEBUG is set. Verbose logging in production risks writing customer values into the log.');
}

// The standing release blocker.
//
// Credentials for this project were handled outside the repository during earlier batches
// and must be treated as exposed until they are rotated. No batch since has been authorized
// to rotate them, and a scanner finding nothing does not clear it, so the blocker is
// asserted here by default. It is cleared only by the owner stating, in the environment,
// that each credential has actually been rotated and the new one verified — a deliberate
// act, recorded, rather than a check that quietly passes.
if ((process.env.CREDENTIALS_ROTATED_VERIFIED ?? '').trim() !== 'true') {
  problems.push(
    'RELEASE BLOCKER: the credentials previously handled outside the repository have not been recorded as rotated ' +
      'and verified. Rotate each one (database, SMTP, R2, session secret), verify the replacement, then set ' +
      'CREDENTIALS_ROTATED_VERIFIED=true. Production release is blocked until then, whatever else passes here.',
  );
} else {
  notes.push('Credential rotation is recorded as done and verified by the owner. This script cannot check the values themselves.');
}

if (!isProduction) {
  notes.push(`NODE_ENV is "${process.env.NODE_ENV ?? 'unset'}", so this run checked a non-production configuration.`);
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
