// Shared PostgreSQL connection settings for the maintenance scripts.
// Must match sanitizeConnectionString() and sslOptions() in src/lib/db.ts.
import { readFileSync } from 'node:fs';

const SSL_URL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslnegotiation'];

/**
 * Drop TLS parameters from the connection string. pg merges values parsed from the
 * connection string OVER the explicit config, and `sslmode=require` resolves to
 * `{ rejectUnauthorized: false }`, so a pasted provider URL could otherwise turn off
 * certificate verification.
 */
export function sanitizeConnectionString(raw) {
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

/**
 * Verified TLS. Certificate and hostname checks stay on; a provider CA may be supplied
 * through DATABASE_CA_CERT, DATABASE_CA_CERT_FILE or NODE_EXTRA_CA_CERTS.
 */
export function sslOptions() {
  if (process.env.DATABASE_SSL !== 'true') return undefined;
  const inline = process.env.DATABASE_CA_CERT?.trim();
  // Hostinger's .env importer cannot carry a multi-line value, so the CA may arrive as a
  // single line with its newlines written as the two characters backslash + n. A real PEM
  // never contains that sequence, so a genuine multi-line value passes through unchanged.
  if (inline) return { rejectUnauthorized: true, ca: inline.replace(/\\n/g, '\n') };
  const file = process.env.DATABASE_CA_CERT_FILE?.trim();
  if (file) return { rejectUnauthorized: true, ca: readFileSync(file, 'utf8') };
  return { rejectUnauthorized: true };
}

/** Client options for a maintenance connection. */
export function clientConfig() {
  return {
    connectionString: sanitizeConnectionString(process.env.DATABASE_URL),
    ssl: sslOptions(),
    connectionTimeoutMillis: 15000,
  };
}
