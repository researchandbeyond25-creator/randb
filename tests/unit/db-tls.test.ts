import { afterEach, describe, expect, it, vi } from 'vitest';
import { sslOptions } from '@/lib/db';

afterEach(() => { vi.unstubAllEnvs(); });

/**
 * Hostinger's .env importer cannot carry a multi-line value, so the Aiven project CA may
 * arrive as a single line with its newlines written as the two characters backslash + n.
 * sslOptions() restores them. These tests pin that behaviour and, just as importantly,
 * pin that no TLS verification is relaxed to make it work.
 */
const PEM = [
  '-----BEGIN CERTIFICATE-----',
  'U1lOVEhFVElDVEVTVEZJWFRVUkVOT1RBUkVBTENFUlRJRklDQVRFQUFBQUFBQUE=',
  'U1lOVEhFVElDU0VDT05ETElORUZPUlRFU1RJTkdPTkxZQkJCQkJCQkJCQkJCQg==',
  '-----END CERTIFICATE-----',
].join('\n');

/** The same certificate as one line, exactly as the Hostinger import file carries it. */
const SINGLE_LINE = PEM.split('\n').join('\\n');

const ca = () => sslOptions()?.ca;

describe('database CA from the environment', () => {
  it('reconstructs the original PEM from escaped newlines, byte for byte', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_CA_CERT', SINGLE_LINE);
    expect(SINGLE_LINE).not.toContain('\n');           // the stored value really is one line
    expect(ca()).toBe(PEM);
    expect(Buffer.from(ca() as string).equals(Buffer.from(PEM))).toBe(true);
    expect(ca()).not.toContain('\\n');                  // no escape sequence survives
  });

  it('leaves an existing multi-line PEM unchanged', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_CA_CERT', PEM);
    expect(ca()).toBe(PEM);
  });

  it('produces an identical certificate from either form', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_CA_CERT', PEM);
    const fromMultiline = ca();
    vi.stubEnv('DATABASE_CA_CERT', SINGLE_LINE);
    expect(ca()).toBe(fromMultiline);
  });

  it('restores every line, not just the first', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_CA_CERT', SINGLE_LINE);
    const lines = (ca() as string).split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('-----BEGIN CERTIFICATE-----');
    expect(lines[3]).toBe('-----END CERTIFICATE-----');
  });
});

describe('TLS verification stays strict', () => {
  it('keeps certificate verification on for every supported CA form', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    for (const value of [SINGLE_LINE, PEM, '']) {
      vi.stubEnv('DATABASE_CA_CERT', value);
      expect(sslOptions()).toMatchObject({ rejectUnauthorized: true });
    }
  });

  it('never overrides hostname verification', () => {
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_CA_CERT', SINGLE_LINE);
    // pg passes host/servername to tls.connect, so Node's default checkServerIdentity
    // performs the hostname check. Supplying our own would silently disable it.
    expect(sslOptions()).not.toHaveProperty('checkServerIdentity');
    expect(Object.keys(sslOptions() as object).sort()).toEqual(['ca', 'rejectUnauthorized']);
  });

  it('uses no TLS at all unless DATABASE_SSL is exactly true', () => {
    vi.stubEnv('DATABASE_SSL', 'false');
    expect(sslOptions()).toBeUndefined();
    vi.stubEnv('DATABASE_SSL', 'TRUE');
    expect(sslOptions()).toBeUndefined();
  });
});
