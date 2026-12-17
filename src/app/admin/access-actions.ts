'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { assertPermission } from '@/lib/access/guard';
import { recordAudit } from '@/lib/access/audit';
import { isLeadScope, isPermissionKey, LEAD_SCOPES } from '@/lib/access/permissions';
import { revokeSessions, type AdminIdentity } from '@/lib/access/session';
import { query, queryOne } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { firstErrors, formToObject } from '@/lib/validation';

/**
 * GP-07.4 — administrator and role management.
 *
 * Every action here changes who may do what, so each one is written to the same shape:
 *
 *   1. `assertPermission` — a server-side check, never a check the form made.
 *   2. Read the *target's* current state from the database. A decision about an account is
 *      made from the stored record, never from a name, an email or a hidden field that
 *      arrived with the request.
 *   3. Refuse the dangerous cases explicitly, with a message that says why.
 *   4. Make the change, then record an audit entry naming actor, action, resource and
 *      outcome — and nothing else. No password, no token, no copy of the row.
 *
 * The database holds the last line of defence: migration 0008's triggers refuse to
 * disable, delete or demote the last active owner whatever this file does. The checks here
 * exist so a legitimate operator gets a sentence they can act on instead of a constraint
 * violation, not because the triggers are optional.
 */

type TargetAdmin = {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  role_id: number | null;
  role_key: string | null;
  is_owner: boolean | null;
  lead_scope: string;
};

const TARGET_SQL = `
  SELECT a.id, a.name, a.email, a.is_active, a.role_id, a.lead_scope,
         r.key AS role_key, r.is_owner AS is_owner
    FROM admins a
    LEFT JOIN admin_roles r ON r.id = a.role_id
   WHERE a.id = $1
`;

const USERS = '/admin/access/users';
const ROLES = '/admin/access/roles';

// Annotated `never` so the type checker treats a call as the end of that branch: a guard
// that redirects really does stop the action, and the code after it is unreachable.
function back(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}
function done(path: string, message: string): never {
  revalidatePath(path);
  redirect(`${path}?saved=${encodeURIComponent(message)}`);
}

async function loadTarget(id: number): Promise<TargetAdmin | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryOne<TargetAdmin>(TARGET_SQL, [id]);
}

/** How many active owners exist right now. Read, never assumed. */
async function activeOwnerCount(): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n
       FROM admins a JOIN admin_roles r ON r.id = a.role_id
      WHERE a.is_active AND r.is_owner`,
  );
  return row?.n ?? 0;
}

/**
 * The owner role may only be given by an owner.
 *
 * Without this, any account holding `admins.manage` could promote itself and the role
 * would stop meaning anything. `admins.manage` is a preset grant of the Administrator
 * role, so this is not a theoretical case.
 */
function mayAssignOwner(actor: AdminIdentity): boolean {
  return actor.isOwner;
}

// ---------------- Accounts ----------------

const createSchema = z.object({
  name: z.string().trim().min(2, 'Enter the administrator’s name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(200),
  role_key: z.string().trim().min(1, 'Choose a role'),
  lead_scope: z.string().trim().default('assigned'),
  password: z.string().min(12, 'The initial password must be at least 12 characters').max(200),
  confirm: z.string(),
});

/**
 * Creates an administrator with an initial credential the owner types.
 *
 * There is no generated password and no invitation email, for one reason each: a generated
 * password would have to be displayed to be useful, and displaying or storing a plaintext
 * password is not permitted in this batch; an invitation email would be a real message to a
 * real person, which this batch does not authorize. The owner therefore sets the first
 * password and passes it on out of band, and the new administrator changes it from
 * Settings. Nothing but the hash is written, and the audit entry records that a credential
 * was set, never what it was.
 */
export async function createAdministrator(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const parsed = createSchema.safeParse(formToObject(form));
  if (!parsed.success) back(`${USERS}/new`, Object.values(firstErrors(parsed.error))[0] ?? 'Check the form');
  const input = parsed.data;

  if (input.password !== input.confirm) back(`${USERS}/new`, 'The two passwords do not match');
  if (!isLeadScope(input.lead_scope)) back(`${USERS}/new`, 'Choose a valid lead scope');

  const role = await queryOne<{ id: number; key: string; is_owner: boolean }>(
    'SELECT id, key, is_owner FROM admin_roles WHERE key = $1',
    [input.role_key],
  );
  if (!role) back(`${USERS}/new`, 'That role no longer exists');
  if (role.is_owner && !mayAssignOwner(actor)) {
    await recordAudit({
      identity: actor,
      action: 'admin.create',
      resourceType: 'admin',
      resourceId: input.email,
      outcome: 'denied',
      summary: 'Attempted to create an account in the owner role without owner authority.',
    });
    back(`${USERS}/new`, 'Only an owner can place an account in the owner role');
  }

  const existing = await queryOne<{ id: number }>('SELECT id FROM admins WHERE lower(email) = $1', [input.email]);
  if (existing) back(`${USERS}/new`, 'An administrator with that email already exists');

  const created = await queryOne<{ id: number }>(
    `INSERT INTO admins (name, email, password_hash, role_id, lead_scope, is_active, password_set_at)
     VALUES ($1, $2, $3, $4, $5, TRUE, now())
     RETURNING id`,
    [input.name, input.email, hashPassword(input.password), role.id, input.lead_scope],
  );

  await recordAudit({
    identity: actor,
    action: 'admin.create',
    resourceType: 'admin',
    resourceId: created?.id ?? input.email,
    summary: `Created ${input.name} in role ${role.key} with ${input.lead_scope} lead scope. Initial credential set.`,
  });
  done(USERS, `${input.name} can now sign in. Pass the initial password on directly; it is not shown again.`);
}

export async function setAdministratorRole(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const id = Number(form.get('id')) || 0;
  const roleKey = String(form.get('role_key') ?? '');
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');

  const role = await queryOne<{ id: number; key: string; name: string; is_owner: boolean }>(
    'SELECT id, key, name, is_owner FROM admin_roles WHERE key = $1',
    [roleKey],
  );
  if (!role) back(USERS, 'That role no longer exists');

  // Self-lockout: an administrator moving themselves out of their own authority is the
  // most common way to lose access to this screen entirely.
  if (target.id === actor.id && !role.is_owner) {
    back(USERS, 'You cannot change your own role. Ask another owner to do it.');
  }
  if (role.is_owner && !mayAssignOwner(actor)) {
    await recordAudit({
      identity: actor,
      action: 'admin.role_change',
      resourceType: 'admin',
      resourceId: target.id,
      outcome: 'denied',
      summary: 'Attempted to grant the owner role without owner authority.',
    });
    back(USERS, 'Only an owner can grant the owner role');
  }
  // Demoting the last owner is refused by the database too; this is the readable version.
  if (target.is_owner && !role.is_owner && (await activeOwnerCount()) <= 1) {
    back(USERS, 'This is the only active owner. Promote another owner before changing this one.');
  }

  await query('UPDATE admins SET role_id = $2, updated_at = now() WHERE id = $1', [target.id, role.id]);
  // A role change alters authority, so every existing session for that account is
  // invalidated rather than being allowed to run on with the old permission set.
  await revokeSessions(target.id);

  await recordAudit({
    identity: actor,
    action: 'admin.role_change',
    resourceType: 'admin',
    resourceId: target.id,
    summary: `Role changed from ${target.role_key ?? 'none'} to ${role.key}; sessions revoked.`,
  });
  done(USERS, `${target.name} is now ${role.name}. Their existing sessions have been signed out.`);
}

export async function setAdministratorScope(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const id = Number(form.get('id')) || 0;
  const scope = String(form.get('lead_scope') ?? '');
  if (!isLeadScope(scope)) back(USERS, 'Choose a valid lead scope');
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');

  await query('UPDATE admins SET lead_scope = $2, updated_at = now() WHERE id = $1', [target.id, scope]);
  await recordAudit({
    identity: actor,
    action: 'admin.scope_change',
    resourceType: 'admin',
    resourceId: target.id,
    summary: `Lead scope changed from ${target.lead_scope} to ${scope}.`,
  });
  done(USERS, `${target.name} can now reach ${LEAD_SCOPES.find((s) => s.key === scope)?.label ?? scope}.`);
}

export async function disableAdministrator(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const id = Number(form.get('id')) || 0;
  const reason = String(form.get('reason') ?? '').slice(0, 200);
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');
  if (target.id === actor.id) back(USERS, 'You cannot disable your own account');
  if (target.is_owner && (await activeOwnerCount()) <= 1) {
    back(USERS, 'This is the only active owner and cannot be disabled');
  }

  await query(
    `UPDATE admins SET is_active = FALSE, disabled_at = now(), disabled_reason = $2, updated_at = now()
      WHERE id = $1`,
    [target.id, reason],
  );
  // Disabling has to take effect now, not at the next sign-in. The epoch bump makes every
  // cookie already issued for this account invalid on its next request.
  await revokeSessions(target.id);

  await recordAudit({
    identity: actor,
    action: 'admin.disable',
    resourceType: 'admin',
    resourceId: target.id,
    summary: `Account disabled and sessions revoked.${reason ? ` Reason recorded.` : ''}`,
  });
  done(USERS, `${target.name} has been disabled and signed out of every session.`);
}

export async function reactivateAdministrator(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const id = Number(form.get('id')) || 0;
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');
  if (target.role_id === null) {
    back(USERS, 'Assign a role before reactivating this account, or it will sign in able to do nothing');
  }

  await query(
    `UPDATE admins SET is_active = TRUE, disabled_at = NULL, disabled_reason = '', updated_at = now()
      WHERE id = $1`,
    [target.id],
  );
  await recordAudit({
    identity: actor,
    action: 'admin.reactivate',
    resourceType: 'admin',
    resourceId: target.id,
    summary: 'Account reactivated.',
  });
  done(USERS, `${target.name} can sign in again.`);
}

export async function revokeAdministratorSessions(form: FormData) {
  // GP-07 acceptance: this is `sessions.revoke`, the permission the registry defines for it,
  // not `admins.manage`. Until this change the dedicated permission granted nothing, so a
  // role could be given it and still be unable to sign anyone out. The owner holds every
  // permission, so nobody's authority narrows here.
  const actor = await assertPermission('sessions.revoke');
  const id = Number(form.get('id')) || 0;
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');

  await revokeSessions(target.id);
  await recordAudit({
    identity: actor,
    action: 'admin.session_revoke',
    resourceType: 'admin',
    resourceId: target.id,
    summary: 'All sessions revoked.',
  });
  done(USERS, `${target.name} has been signed out of every device.`);
}

/**
 * Sets another administrator's password.
 *
 * Refused for an owner other than yourself: resetting the owner's credential is exactly the
 * move an attacker with `admins.manage` would make, and this batch has no authorization to
 * reset the existing owner's password. An owner who has lost access uses the local
 * `create-admin` script, which runs on the machine rather than through the browser.
 */
export async function setAdministratorPassword(form: FormData) {
  const actor = await assertPermission('admins.manage');
  const id = Number(form.get('id')) || 0;
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  const target = await loadTarget(id);
  if (!target) back(USERS, 'That administrator no longer exists');
  if (password.length < 12) back(USERS, 'The password must be at least 12 characters');
  if (password !== confirm) back(USERS, 'The two passwords do not match');
  if (target.is_owner && target.id !== actor.id) {
    await recordAudit({
      identity: actor,
      action: 'admin.password_set',
      resourceType: 'admin',
      resourceId: target.id,
      outcome: 'denied',
      summary: 'Attempted to reset an owner’s password.',
    });
    back(USERS, 'An owner’s password cannot be reset from here');
  }

  await query(
    `UPDATE admins SET password_hash = $2, password_set_at = now(), session_epoch = session_epoch + 1,
            updated_at = now()
      WHERE id = $1`,
    [target.id, hashPassword(password)],
  );
  await recordAudit({
    identity: actor,
    action: 'admin.password_set',
    resourceType: 'admin',
    resourceId: target.id,
    summary: 'Password replaced and sessions revoked.',
  });
  done(USERS, `${target.name} has a new password and has been signed out. Pass it on directly.`);
}

// ---------------- Roles ----------------

export async function saveRolePermissions(form: FormData) {
  const actor = await assertPermission('roles.manage');
  const id = Number(form.get('id')) || 0;
  const role = await queryOne<{ id: number; key: string; name: string; is_owner: boolean }>(
    'SELECT id, key, name, is_owner FROM admin_roles WHERE id = $1',
    [id],
  );
  if (!role) back(ROLES, 'That role no longer exists');
  // The owner role's authority is the `is_owner` flag itself, not a list of grants. Editing
  // its rows would suggest the owner could be restricted, which is not how it is resolved.
  if (role.is_owner) back(ROLES, 'The owner role holds every permission by definition and cannot be edited');

  const keys = form
    .getAll('permission')
    .map((value) => String(value))
    .filter((value, index, all) => all.indexOf(value) === index)
    .filter(isPermissionKey);

  await query('DELETE FROM admin_role_permissions WHERE role_id = $1', [role.id]);
  if (keys.length > 0) {
    await query(
      `INSERT INTO admin_role_permissions (role_id, permission_key)
       SELECT $1, k FROM unnest($2::text[]) AS k`,
      [role.id, keys],
    );
  }

  // Authority changed for everyone holding this role, so their sessions go too.
  const holders = await query<{ id: number }>('SELECT id FROM admins WHERE role_id = $1', [role.id]);
  for (const holder of holders) await revokeSessions(holder.id);

  await recordAudit({
    identity: actor,
    action: 'role.permissions_change',
    resourceType: 'role',
    resourceId: role.key,
    summary: `Now grants ${keys.length} permission${keys.length === 1 ? '' : 's'}; ${holders.length} session set${holders.length === 1 ? '' : 's'} revoked.`,
  });
  done(`${ROLES}/${role.id}`, `${role.name} now grants ${keys.length} permission${keys.length === 1 ? '' : 's'}.`);
}

const roleSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{2,39}$/, 'Use lowercase letters, numbers and underscores'),
  name: z.string().trim().min(2, 'Name the role').max(80),
  description: z.string().trim().max(300).default(''),
});

export async function createRole(form: FormData) {
  const actor = await assertPermission('roles.manage');
  const parsed = roleSchema.safeParse(formToObject(form));
  if (!parsed.success) back(`${ROLES}/new`, Object.values(firstErrors(parsed.error))[0] ?? 'Check the form');
  const input = parsed.data;

  const existing = await queryOne<{ id: number }>('SELECT id FROM admin_roles WHERE key = $1', [input.key]);
  if (existing) back(`${ROLES}/new`, 'A role with that key already exists');

  const created = await queryOne<{ id: number }>(
    `INSERT INTO admin_roles (key, name, description, is_owner, is_system, sort_order)
     VALUES ($1, $2, $3, FALSE, FALSE, 100)
     RETURNING id`,
    [input.key, input.name, input.description],
  );
  await recordAudit({
    identity: actor,
    action: 'role.create',
    resourceType: 'role',
    resourceId: input.key,
    summary: `Created with no permissions. Grants must be chosen explicitly.`,
  });
  done(`${ROLES}/${created?.id ?? ''}`, `${input.name} exists and grants nothing yet. Choose its permissions.`);
}

export async function deleteRole(form: FormData) {
  const actor = await assertPermission('roles.manage');
  const id = Number(form.get('id')) || 0;
  const role = await queryOne<{ id: number; key: string; name: string; is_owner: boolean; is_system: boolean }>(
    'SELECT id, key, name, is_owner, is_system FROM admin_roles WHERE id = $1',
    [id],
  );
  if (!role) back(ROLES, 'That role no longer exists');
  if (role.is_owner || role.is_system) back(ROLES, 'A system role cannot be deleted');

  const holders = await queryOne<{ n: number }>('SELECT COUNT(*)::int AS n FROM admins WHERE role_id = $1', [role.id]);
  const held = holders?.n ?? 0;
  if (held > 0) {
    back(ROLES, `${held} administrator${held === 1 ? ' holds' : 's hold'} this role. Move them first.`);
  }

  await query('DELETE FROM admin_roles WHERE id = $1', [role.id]);
  await recordAudit({
    identity: actor,
    action: 'role.delete',
    resourceType: 'role',
    resourceId: role.key,
    summary: 'Role deleted; it held no administrators.',
  });
  done(ROLES, `${role.name} has been deleted.`);
}
