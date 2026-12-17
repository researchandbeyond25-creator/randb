import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import registry from '../../db/access-registry.json';

/**
 * Every permission in the registry must be enforced somewhere in the application.
 *
 * A permission that nothing checks is worse than a missing one: it appears on the roles
 * screen, an owner grants or withholds it believing it governs something, and it governs
 * nothing. The GP-07 acceptance run found three — `content.publish` and `sessions.revoke`
 * were defined but the actions guarded on a broader permission instead, and `reports.export`
 * described a feature that does not exist. The first two are now enforced; the third was
 * removed from the registry, to come back with the feature.
 *
 * This test is the guard against the next one. It reads the source rather than the runtime,
 * which is enough: a key that appears in no file cannot be checked at run time.
 */

const root = path.join(process.cwd(), 'src');

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const files = sources(root).map((f) => ({ file: path.relative(process.cwd(), f), text: readFileSync(f, 'utf8') }));
const keys: string[] = registry.permissions.map((p: { key: string }) => p.key);

/** The registry itself and the typed key list are definitions, not enforcement. */
const DEFINITIONS = ['src/lib/access/permissions.ts'];
const enforcement = files.filter((f) => !DEFINITIONS.includes(f.file.replace(/\\/g, '/')));

describe('the permission registry', () => {
  it('defines at least the nine groups the panel is organised by', () => {
    expect(new Set(registry.permissions.map((p: { group: string }) => p.group)).size).toBeGreaterThanOrEqual(9);
  });

  it('has no permission that nothing in the application checks', () => {
    const orphans = keys.filter((key) => !enforcement.some((f) => f.text.includes(`'${key}'`)));
    expect(orphans, `defined but never checked: ${orphans.join(', ')}`).toEqual([]);
  });

  it('grants every preset only permissions that exist', () => {
    const known = new Set(keys);
    const unknown: string[] = [];
    for (const [role, granted] of Object.entries(registry.rolePresets as Record<string, unknown>)) {
      if (role.startsWith('$') || !Array.isArray(granted)) continue;
      for (const key of granted as string[]) if (!known.has(key)) unknown.push(`${role}: ${key}`);
    }
    expect(unknown, unknown.join(', ')).toEqual([]);
  });

  it('keeps publishing separable from editing', () => {
    // Both exist, and the publish actions check the publish permission. If these ever point
    // at the same key again, a role granted editing could put content on the public site.
    const cms = enforcement.find((f) => f.file.replace(/\\/g, '/') === 'src/app/admin/cms-actions.ts');
    expect(cms, 'cms-actions.ts not found').toBeTruthy();
    expect(cms!.text).toContain("assertPermission('content.publish')");
    expect(keys).toContain('content.edit');
    expect(keys).toContain('content.publish');
  });

  it('checks session revocation against its own permission', () => {
    const access = enforcement.find((f) => f.file.replace(/\\/g, '/') === 'src/app/admin/access-actions.ts');
    expect(access, 'access-actions.ts not found').toBeTruthy();
    expect(access!.text).toContain("assertPermission('sessions.revoke')");
  });
});
