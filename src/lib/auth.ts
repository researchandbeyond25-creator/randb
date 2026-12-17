import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { queryOne } from './db';
import { createSessionToken, readSessionPayload, SESSION_COOKIE, SESSION_MAX_AGE, sessionVersion } from './session';

export type Admin = { id: number; name: string; email: string };

function secureCookies(): boolean {
  return process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
}

export async function startSession(adminId: number, passwordHash: string, epoch = 0) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, createSessionToken(adminId, Date.now(), sessionVersion(passwordHash), epoch), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/**
 * GP-07.4 extended this with two server-side checks that every existing admin page gets
 * for free, because they all call it: a disabled account is not a session, and a cookie
 * issued before the account's current `session_epoch` is not a session either. That is
 * what makes "revoke sessions" and "disable account" take effect immediately rather than
 * whenever the cookie happens to expire.
 */
export async function getCurrentAdmin(): Promise<Admin | null> {
  const jar = await cookies();
  const session = readSessionPayload(jar.get(SESSION_COOKIE)?.value);
  if (!session?.version) return null;
  const admin = await queryOne<Admin & { password_hash: string; is_active: boolean; session_epoch: number }>(
    'SELECT id, name, email, password_hash, is_active, session_epoch FROM admins WHERE id = $1',
    [session.aid],
  );
  if (!admin || !admin.is_active) return null;
  if (session.version !== sessionVersion(admin.password_hash)) return null;
  // A missing epoch reads as 0, so a cookie issued before GP-07 stays valid until
  // something revokes it.
  if ((session.epoch ?? 0) < admin.session_epoch) return null;
  return { id: admin.id, name: admin.name, email: admin.email };
}

/**
 * A valid session, or the login screen.
 *
 * Superseded by `requireIdentity` and `requirePermission` in `src/lib/access/guard.ts`,
 * which answer the question this one cannot: *what* may this administrator do. GP-07.4
 * converted every page, server action and admin API route to those, so nothing in the
 * application calls this any more.
 *
 * It is kept because it is still the honest primitive for "signed in at all", and because
 * deleting an exported helper that the integration tests mock would be a change to the
 * tests rather than to the product. New code must use the access guard: a bare session
 * check is not authorization.
 *
 * @deprecated Use `requireIdentity` or `requirePermission` from `@/lib/access/guard`.
 */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}
