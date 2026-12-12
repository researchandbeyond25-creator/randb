import { afterEach, describe, expect, it } from 'vitest';
import { clearEnv, restoreEnv, setEnv } from '../setup/env';
import { sanitizeConnectionString, sslOptions } from '@/lib/db';
import { createSessionToken, readSessionToken, SESSION_MAX_AGE } from '@/lib/session';
import { extensionOf, resolveStoredPath, safeFileName } from '@/lib/uploads';

describe('security-sensitive helpers', () => {
  it('accepts valid sessions and rejects tampered, malformed and expired tokens', () => {
    const now = Date.UTC(2026, 0, 1); const token = createSessionToken(42, now);
    expect(readSessionToken(token, now)).toBe(42);
    expect(readSessionToken(token + 'x', now)).toBeNull();
    expect(readSessionToken('bad', now)).toBeNull();
    expect(readSessionToken(token, now + SESSION_MAX_AGE * 1000 + 1)).toBeNull();
  });
  it('contains stored paths and sanitizes names', () => {
    expect(resolveStoredPath('../.env')).toBeNull();
    expect(resolveStoredPath('folder/file.pdf')).not.toBeNull();
    expect(extensionOf('REPORT.PDF')).toBe('pdf');
    expect(safeFileName('../bad<>.pdf')).toBe('bad__.pdf');
  });
});

describe('database TLS configuration', () => {
  // Restoring through the shared helper, because assigning an absent value back to
  // process.env stores the string "undefined" — and because the vmThreads pool shares
  // one process.env across test files, that clobbered another file's TLS variables
  // while its test was still running.
  afterEach(restoreEnv);

  it('strips connection-string TLS parameters that would weaken verification', () => {
    // pg merges parsed connection-string values over the explicit config, and
    // `sslmode=require` resolves to rejectUnauthorized:false in pg-connection-string.
    const { connectionString, stripped } = sanitizeConnectionString(
      'postgresql://u:p@db.example.net:19710/rb?sslmode=require&sslrootcert=/tmp/ca.pem&application_name=rb',
    );
    expect(stripped).toEqual(['sslmode', 'sslrootcert']);
    expect(connectionString).not.toContain('sslmode');
    expect(connectionString).not.toContain('sslrootcert');
    // Unrelated parameters and the rest of the URL survive untouched.
    expect(connectionString).toContain('application_name=rb');
    expect(connectionString).toContain('db.example.net:19710');
  });

  it('leaves a connection string without TLS parameters alone', () => {
    const url = 'postgresql://u:p@db.example.net:19710/rb';
    expect(sanitizeConnectionString(url)).toEqual({ connectionString: url, stripped: [] });
    expect(sanitizeConnectionString(undefined)).toEqual({ connectionString: undefined, stripped: [] });
  });

  it('always verifies the certificate when TLS is enabled', () => {
    clearEnv('DATABASE_CA_CERT');
    clearEnv('DATABASE_CA_CERT_FILE');
    setEnv('DATABASE_SSL', 'false');
    expect(sslOptions()).toBeUndefined();

    setEnv('DATABASE_SSL', 'true');
    expect(sslOptions()).toEqual({ rejectUnauthorized: true });

    setEnv('DATABASE_CA_CERT', '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----');
    expect(sslOptions()).toEqual({
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----',
    });
  });
});
