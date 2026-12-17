import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { queryOne } from '../db';
import { readSessionPayload, SESSION_COOKIE, sessionVersion } from '../session';
import { PERMISSION_KEYS, type PermissionKey } from './permissions';
import { identityFor, can, canAny, type AdminIdentity } from './session';
import { recordAudit } from './audit';

/**
 * GP-07.4 — the one place authorization is decided.
 *
 * Every admin page, server action and admin API route calls one of these. The rules they
 * implement:
 *
 *   * **Sidebar visibility is not authorization.** The navigation asks the same functions,
 *     but hiding a link has never protected anything: a denied route returns 403 whether
 *     or not its link was rendered, and the route tests prove it by requesting paths that
 *     were never linked.
 *   * **A denial is recorded.** `requirePermission` writes a `denied` audit entry for a
 *     sensitive permission, so an attempt to reach something is visible even when it
 *     failed. It does not write one for ordinary reads, which would turn the audit trail
 *     into a request log.
 *   * **The session is validated server-side on every call.** Password version *and*
 *     session epoch are compared against the database. A cookie that was valid a moment
 *     ago stops working the moment the account is disabled or its role changes.
 */

export class AccessDenied extends Error {
  readonly permission: PermissionKey;
  constructor(permission: PermissionKey) {
    super(`Not permitted: ${permission}`);
    this.name = 'AccessDenied';
    this.permission = permission;
  }
}

type SessionRow = { password_hash: string; session_epoch: number; is_active: boolean };

/**
 * The current administrator with their authority, or null.
 *
 * Deliberately returns null rather than redirecting, so that a layout can render an
 * unauthorized state and an API route can answer 401 without a navigation.
 */
export async function currentIdentity(): Promise<AdminIdentity | null> {
  const jar = await cookies();
  const session = readSessionPayload(jar.get(SESSION_COOKIE)?.value);
  if (!session?.version) return null;

  const row = await queryOne<SessionRow>(
    'SELECT password_hash, session_epoch, is_active FROM admins WHERE id = $1',
    [session.aid],
  );
  if (!row || !row.is_active) return null;
  if (session.version !== sessionVersion(row.password_hash)) return null;
  // A cookie issued before the current epoch has been revoked. Missing epoch reads as 0,
  // which keeps pre-GP-07 cookies valid until something actually revokes them.
  if ((session.epoch ?? 0) < row.session_epoch) return null;

  return identityFor(session.aid, PERMISSION_KEYS);
}

/** For an admin page: a valid session, or the login screen. */
export async function requireIdentity(): Promise<AdminIdentity> {
  const identity = await currentIdentity();
  if (!identity) redirect('/admin/login');
  return identity;
}

/**
 * For an admin page: a valid session that holds `permission`, or a 403 page.
 *
 * The redirect target carries the permission so the unauthorized screen can say which
 * authority was missing — useful to an owner deciding what to grant, and harmless to
 * disclose to someone who already has a valid session.
 */
export async function requirePermission(permission: PermissionKey): Promise<AdminIdentity> {
  const identity = await requireIdentity();
  if (!can(identity, permission)) {
    await recordAudit({
      identity,
      action: 'access.denied',
      resourceType: 'permission',
      resourceId: permission,
      outcome: 'denied',
      summary: `Blocked from ${permission}.`,
    });
    redirect(`/admin/not-permitted?need=${encodeURIComponent(permission)}`);
  }
  return identity;
}

/** For a page reachable by more than one authority. */
export async function requireAnyPermission(permissions: PermissionKey[]): Promise<AdminIdentity> {
  const identity = await requireIdentity();
  if (!canAny(identity, permissions)) {
    await recordAudit({
      identity,
      action: 'access.denied',
      resourceType: 'permission',
      resourceId: permissions.join(','),
      outcome: 'denied',
      summary: `Blocked from ${permissions.join(' or ')}.`,
    });
    redirect(`/admin/not-permitted?need=${encodeURIComponent(permissions[0])}`);
  }
  return identity;
}

/**
 * For a server action or an API route: throws instead of redirecting.
 *
 * A server action that redirects on denial is indistinguishable from one that succeeded
 * and then navigated, which is exactly the ambiguity an authorization check should not
 * have. Callers catch `AccessDenied` and answer 403.
 */
export async function assertPermission(permission: PermissionKey): Promise<AdminIdentity> {
  const identity = await currentIdentity();
  if (!identity) throw new AccessDenied(permission);
  if (!can(identity, permission)) {
    await recordAudit({
      identity,
      action: 'access.denied',
      resourceType: 'permission',
      resourceId: permission,
      outcome: 'denied',
      summary: `Blocked from ${permission}.`,
    });
    throw new AccessDenied(permission);
  }
  return identity;
}
