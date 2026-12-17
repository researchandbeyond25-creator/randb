/**
 * Synchronises the authorization registry into the database.
 *
 *   node --env-file=.env scripts/sync-access.mjs            sync permissions and presets
 *   node --env-file=.env scripts/sync-access.mjs --status    report without writing
 *
 * `db/access-registry.json` is the single source of truth for which permissions exist.
 * This script makes the database agree with it:
 *
 *   1. Every permission in the registry exists in `admin_permissions`, with its current
 *      label and description.
 *   2. A permission that is no longer in the registry is removed, which cascades to the
 *      grants that referenced it. An authority the code no longer checks must not stay
 *      grantable — a stale row in a permission table is a permission nobody is enforcing.
 *   3. Each preset role holds exactly the permissions the registry lists for it, **unless
 *      it has been edited**: a role whose grants differ from the preset is left alone, so
 *      an owner's deliberate change is never silently reverted by a later run. `--reset`
 *      forces the preset back.
 *   4. There is always an active owner. If no administrator holds the owner role, the
 *      lowest-id active administrator is moved into it — by id, never by name or email,
 *      because trusting a string here would let an untrusted value decide who the owner
 *      is.
 *
 * Safe to run repeatedly. It writes no credential and reads none.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const statusOnly = process.argv.includes('--status');
const resetPresets = process.argv.includes('--reset');

const registry = JSON.parse(await readFile(path.join(root, 'db', 'access-registry.json'), 'utf8'));
const permissions = registry.permissions.filter((p) => typeof p.key === 'string');
const presets = Object.fromEntries(
  Object.entries(registry.rolePresets).filter(([key, value]) => key !== '$comment' && Array.isArray(value)),
);

const client = new pg.Client(clientConfig());
let failed = false;

const say = (mark, text) => console.log(`  ${mark} ${text}`);

try {
  await client.connect();

  const known = new Set(permissions.map((p) => p.key));
  for (const [role, keys] of Object.entries(presets)) {
    const unknown = keys.filter((k) => !known.has(k));
    if (unknown.length) {
      console.error(`✖ role preset "${role}" lists permissions that are not in the registry: ${unknown.join(', ')}`);
      process.exit(1);
    }
  }

  const { rows: existing } = await client.query('SELECT key FROM admin_permissions');
  const existingKeys = new Set(existing.map((r) => r.key));
  const toAdd = permissions.filter((p) => !existingKeys.has(p.key)).map((p) => p.key);
  const toRemove = [...existingKeys].filter((k) => !known.has(k));

  if (statusOnly) {
    say('·', `registry permissions: ${permissions.length}`);
    say('·', `in database: ${existingKeys.size}`);
    say(toAdd.length ? '!' : '✔', toAdd.length ? `missing: ${toAdd.join(', ')}` : 'no missing permissions');
    say(toRemove.length ? '!' : '✔', toRemove.length ? `stale: ${toRemove.join(', ')}` : 'no stale permissions');
    const { rows: roles } = await client.query(
      `SELECT r.key, r.is_owner, COUNT(rp.permission_key)::int AS grants
         FROM admin_roles r LEFT JOIN admin_role_permissions rp ON rp.role_id = r.id
        GROUP BY r.key, r.is_owner ORDER BY r.key`,
    );
    for (const role of roles) {
      say('·', `role ${role.key.padEnd(20)} ${role.is_owner ? 'owner (every permission)' : `${role.grants} grant(s)`}`);
    }
    const { rows: owners } = await client.query(
      'SELECT COUNT(*)::int AS n FROM admins a JOIN admin_roles r ON r.id = a.role_id WHERE r.is_owner AND a.is_active',
    );
    say(owners[0].n > 0 ? '✔' : '!', `active owners: ${owners[0].n}`);
    await client.end();
    process.exit(0);
  }

  await client.query('BEGIN');

  for (const permission of permissions) {
    await client.query(
      `INSERT INTO admin_permissions (key, group_key, label, description, is_sensitive, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (key) DO UPDATE
          SET group_key = EXCLUDED.group_key,
              label = EXCLUDED.label,
              description = EXCLUDED.description,
              is_sensitive = EXCLUDED.is_sensitive,
              sort_order = EXCLUDED.sort_order`,
      [
        permission.key,
        permission.group,
        permission.label,
        permission.description ?? '',
        permission.sensitive === true,
        permissions.indexOf(permission) * 10,
      ],
    );
  }
  say('✔', `${permissions.length} permission(s) present`);

  if (toRemove.length) {
    await client.query('DELETE FROM admin_permissions WHERE key = ANY($1)', [toRemove]);
    say('✔', `${toRemove.length} stale permission(s) removed: ${toRemove.join(', ')}`);
  }

  for (const [roleKey, keys] of Object.entries(presets)) {
    const { rows } = await client.query('SELECT id FROM admin_roles WHERE key = $1', [roleKey]);
    if (!rows.length) {
      say('!', `role ${roleKey} does not exist; skipped`);
      continue;
    }
    const roleId = rows[0].id;
    const { rows: current } = await client.query(
      'SELECT permission_key FROM admin_role_permissions WHERE role_id = $1',
      [roleId],
    );
    const currentKeys = current.map((r) => r.permission_key).sort();
    const wanted = [...keys].sort();
    const untouched = currentKeys.length === 0;
    const matches = currentKeys.length === wanted.length && currentKeys.every((k, i) => k === wanted[i]);

    if (matches) {
      say('✔', `role ${roleKey.padEnd(20)} already matches its preset (${wanted.length})`);
      continue;
    }
    if (!untouched && !resetPresets) {
      say('·', `role ${roleKey.padEnd(20)} has been edited (${currentKeys.length} grants); left alone — use --reset to restore the preset`);
      continue;
    }
    await client.query('DELETE FROM admin_role_permissions WHERE role_id = $1', [roleId]);
    for (const key of wanted) {
      await client.query(
        'INSERT INTO admin_role_permissions (role_id, permission_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [roleId, key],
      );
    }
    say('✔', `role ${roleKey.padEnd(20)} set to its preset (${wanted.length} grants)`);
  }

  // 4. There must be an active owner.
  const { rows: owners } = await client.query(
    'SELECT COUNT(*)::int AS n FROM admins a JOIN admin_roles r ON r.id = a.role_id WHERE r.is_owner AND a.is_active',
  );
  if (owners[0].n === 0) {
    const { rowCount } = await client.query(
      `UPDATE admins
          SET role_id = (SELECT id FROM admin_roles WHERE is_owner LIMIT 1),
              updated_at = now()
        WHERE id = (SELECT MIN(id) FROM admins WHERE is_active)`,
    );
    say(rowCount ? '✔' : '!', rowCount
      ? 'the lowest-id active administrator was moved into the owner role'
      : 'no active administrator exists yet; create one and run this again');
  } else {
    say('✔', `active owners: ${owners[0].n}`);
  }

  await client.query('COMMIT');
  console.log('✔ Authorization registry is in sync.');
} catch (error) {
  failed = true;
  try { await client.query('ROLLBACK'); } catch { /* the connection may already be gone */ }
  console.error(`✖ ${error.message}`);
} finally {
  await client.end().catch(() => {});
}

process.exit(failed ? 1 : 0);
