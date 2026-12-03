import { readFileSync } from 'node:fs';
import pg from 'pg';

// Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifting).
pg.types.setTypeParser(1082, (value: string) => value);

// TLS parameters that a hosted provider commonly appends to a copy-paste URL.
// Keep this list in sync with scripts/pg-config.mjs.
const SSL_URL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslnegotiation'];

/**
 * Remove TLS parameters from the connection string so a pasted provider URL cannot
 * weaken the TLS settings configured below.
 *
 * pg merges values parsed from `connectionString` OVER the explicit client config
 * (node_modules/pg/lib/connection-parameters.js), and pg-connection-string turns
 * `sslmode=require` into `{ rejectUnauthorized: false }`. A URL ending in
 * `?sslmode=require` — the form most providers hand out — would therefore silently
 * disable certificate verification. Stripping the parameters keeps sslOptions()
 * authoritative.
 */
export function sanitizeConnectionString(raw: string | undefined): {
  connectionString: string | undefined;
  stripped: string[];
} {
  if (!raw) return { connectionString: raw, stripped: [] };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    // Not a URL (e.g. a key=value DSN); hand it back untouched.
    return { connectionString: raw, stripped: [] };
  }
  const stripped: string[] = [];
  for (const name of SSL_URL_PARAMS) {
    if (url.searchParams.has(name)) {
      stripped.push(name);
      url.searchParams.delete(name);
    }
  }
  return { connectionString: stripped.length ? url.href : raw, stripped };
}

/**
 * Verified TLS for remote PostgreSQL. `rejectUnauthorized: true` keeps the
 * certificate-chain check on, and pg passes `host`/`servername` to tls.connect, so
 * the default checkServerIdentity verifies the hostname. Never set
 * `rejectUnauthorized: false` or override `checkServerIdentity` here.
 *
 * Providers that sign certificates with their own CA (Aiven among them) need that CA
 * supplied, either inline via DATABASE_CA_CERT, as a file path via
 * DATABASE_CA_CERT_FILE, or process-wide via NODE_EXTRA_CA_CERTS. Supplying the CA
 * through DATABASE_CA_CERT* is tighter, because it is trusted for this connection
 * only. With no CA configured the system trust store is used, and an untrusted
 * server certificate fails the connection rather than downgrading it.
 *
 * Keep this logic in sync with scripts/pg-config.mjs.
 */
export function sslOptions(): { rejectUnauthorized: true; ca?: string } | undefined {
  if (process.env.DATABASE_SSL !== 'true') return undefined;
  const inline = process.env.DATABASE_CA_CERT?.trim();
  // Hostinger's .env importer cannot carry a multi-line value, so the CA may arrive as a
  // single line with its newlines written as the two characters backslash + n. A real PEM
  // never contains that sequence, so a genuine multi-line value passes through unchanged.
  if (inline) return { rejectUnauthorized: true, ca: inline.replace(/\\n/g, '\n') };
  const file = process.env.DATABASE_CA_CERT_FILE?.trim();
  if (file) {
    // Read synchronously at startup so a missing CA fails fast and visibly.
    return { rejectUnauthorized: true, ca: readFileSync(file, 'utf8') };
  }
  return { rejectUnauthorized: true };
}

const globalForPg = globalThis as unknown as { rbPool?: pg.Pool };

function createPool(): pg.Pool {
  const { connectionString } = sanitizeConnectionString(process.env.DATABASE_URL);
  return new pg.Pool({
    connectionString,
    ssl: sslOptions(),
    connectionTimeoutMillis: 5000,
    // The production database allows 15 connections in total. Stay well inside that
    // so several application instances plus administrative sessions all fit.
    max: 5,
    // Hand idle connections back to the server instead of holding the whole pool open.
    idleTimeoutMillis: 30_000,
  });
}

export const pool = globalForPg.rbPool ?? createPool();

// Reuse one pool across hot reloads in development.
if (process.env.NODE_ENV !== 'production') globalForPg.rbPool = pool;

export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Run several queries in one transaction. */
export async function transaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
