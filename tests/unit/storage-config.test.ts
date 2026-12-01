import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildObjectKey,
  isSafeObjectKey,
  r2ConfigIssues,
  r2Configured,
  storageProvider,
} from '@/lib/storage';

const R2_VARS = [
  'STORAGE_PROVIDER',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_ENDPOINT',
  'R2_REGION',
] as const;

const saved: Record<string, string | undefined> = {};

function setValidConfig() {
  process.env.STORAGE_PROVIDER = 'r2';
  process.env.R2_ACCOUNT_ID = 'acct123';
  process.env.R2_ACCESS_KEY_ID = 'key123';
  process.env.R2_SECRET_ACCESS_KEY = 'secret123';
  process.env.R2_BUCKET_NAME = 'randb-production';
  process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
}

beforeEach(() => {
  for (const v of R2_VARS) {
    saved[v] = process.env[v];
    delete process.env[v];
  }
});

afterEach(() => {
  for (const v of R2_VARS) {
    if (saved[v] === undefined) delete process.env[v];
    else process.env[v] = saved[v];
  }
});

describe('storage provider selection', () => {
  it('stays on local storage unless R2 is explicitly chosen', () => {
    expect(storageProvider()).toBe('local');
    process.env.STORAGE_PROVIDER = 'local';
    expect(storageProvider()).toBe('local');
    process.env.STORAGE_PROVIDER = ' R2 ';
    expect(storageProvider()).toBe('r2');
  });
});

describe('R2 configuration validation', () => {
  it('reports every missing setting rather than failing on the first', () => {
    const issues = r2ConfigIssues();
    expect(r2Configured()).toBe(false);
    for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_ENDPOINT']) {
      expect(issues.some((i) => i.includes(name))).toBe(true);
    }
  });

  it('accepts a correct account-level endpoint', () => {
    setValidConfig();
    expect(r2ConfigIssues()).toEqual([]);
    expect(r2Configured()).toBe(true);
  });

  it('rejects an endpoint that already names the bucket, which would double the prefix', () => {
    setValidConfig();
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com/randb-production';
    const issues = r2ConfigIssues();
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('account-level endpoint');
    expect(issues[0]).toContain('randb-production');
  });

  it('rejects an insecure or malformed endpoint', () => {
    setValidConfig();
    process.env.R2_ENDPOINT = 'http://acct123.r2.cloudflarestorage.com';
    expect(r2ConfigIssues()).toContain('R2_ENDPOINT must use https');
    process.env.R2_ENDPOINT = 'not a url';
    expect(r2ConfigIssues()).toContain('R2_ENDPOINT is not a valid URL');
  });
});

describe('object keys', () => {
  it('refuses keys that could reach outside the intended prefix', () => {
    expect(isSafeObjectKey('2026-12/abc/0f1e-report.pdf')).toBe(true);
    for (const bad of ['', '/leading', 'trailing/', '../escape', 'a//b', 'back\\slash', '.hidden', 'a'.repeat(513)]) {
      expect(isSafeObjectKey(bad)).toBe(false);
    }
  });

  it('generates collision-resistant keys and never trusts the supplied name', () => {
    const key = buildObjectKey('2026-12/folder', '../../etc/passwd; rm -rf /.pdf');
    expect(isSafeObjectKey(key)).toBe(true);
    expect(key.startsWith('2026-12/folder/')).toBe(true);
    expect(key).not.toContain('..');
    expect(key).not.toContain(' ');

    const keys = new Set(Array.from({ length: 200 }, () => buildObjectKey('p', 'report.pdf')));
    expect(keys.size).toBe(200);
  });
});
