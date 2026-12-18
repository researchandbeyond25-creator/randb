import { query, queryOne } from '../db';
import {
  isLeadScope,
  type LeadScope,
  type PermissionKey,
} from './permissions';

/**
 * GP-07.4 — who the current administrator is, and what they may do.
 *
 * `getCurrentAdmin()` in `src/lib/auth.ts` answers "is this a valid session". This module
 * answers the next question — "and what is this administrator permitted to do" — by one
 * query that resolves the account, its role and its grants together.
 *
 * Three properties are deliberate:
 *
 *   1. **Server-authoritative.** Nothing here reads a claim from the cookie beyond the
 *      administrator id. Role, permissions, active state and session epoch all come from
 *      the database on every request, so a role change takes effect immediately and a
 *      stale cookie cannot carry a revoked authority.
 *   2. **Deny by default.** An account with no role resolves to an empty permission set.
 *      There is no implicit grant anywhere; the single exception is `is_owner`, which is
 *      explicit, recorded in the database, and protected by triggers.
 *   3. **One query.** Sidebar rendering, page guards and every server action use the same
 *      resolved object, so a page cannot be guarded by one rule and rendered by another.
 */

export type AdminIdentity = {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  sessionEpoch: number;
  roleId: number | null;
  roleKey: string | null;
  roleName: string | null;
  isOwner: boolean;
  leadScope: LeadScope;
  permissions: Set<PermissionKey>;
};

type IdentityRow = {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  session_epoch: number;
  password_hash: string;
  role_id: number | null;
  role_key: string | null;
  role_name: string | null;
  is_owner: boolean | null;
  lead_scope: string;
  permissions: string[] | null;
};

const IDENTITY_SQL = `
  SELECT a.id,
         a.name,
         a.email,
         a.is_active,
         a.session_epoch,
         a.password_hash,
         a.role_id,
         a.lead_scope,
         r.key              AS role_key,
         r.name             AS role_name,
         r.is_owner         AS is_owner,
         COALESCE(
           (SELECT array_agg(rp.permission_key ORDER BY rp.permission_key)
              FROM admin_role_permissions rp
             WHERE rp.role_id = a.role_id),
           ARRAY[]::text[]
         )                  AS permissions
    FROM admins a
    LEFT JOIN admin_roles r ON r.id = a.role_id
   WHERE a.id = $1
`;

function toIdentity(row: IdentityRow, allKeys: PermissionKey[]): AdminIdentity {
  const isOwner = row.is_owner === true;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    isActive: row.is_active,
    sessionEpoch: row.session_epoch,
    roleId: row.role_id,
    roleKey: row.role_key,
    roleName: row.role_name,
    isOwner,
    // The owner's reach over records is unrestricted for the same reason their permission
    // set is: the role exists so that one person can always fix anything.
    leadScope: isOwner ? 'all' : isLeadScope(row.lead_scope) ? row.lead_scope : 'assigned',
    permissions: new Set(isOwner ? allKeys : (row.permissions ?? [])),
  };
}

/**
 * Resolves an administrator with their authority, or null when the account may not act.
 *
 * A disabled account resolves to null here rather than to an identity with no
 * permissions: "signed in but permitted nothing" is a confusing state to render, and the
 * correct behaviour for a disabled account is to be signed out.
 */
export async function identityFor(adminId: number, allKeys: PermissionKey[]): Promise<AdminIdentity | null> {
  const row = await queryOne<IdentityRow>(IDENTITY_SQL, [adminId]);
  if (!row || !row.is_active) return null;
  return toIdentity(row, allKeys);
}

export function can(identity: AdminIdentity | null, permission: PermissionKey): boolean {
  if (!identity || !identity.isActive) return false;
  return identity.permissions.has(permission);
}

export function canAny(identity: AdminIdentity | null, permissions: PermissionKey[]): boolean {
  return permissions.some((permission) => can(identity, permission));
}

/**
 * The record-level filter for leads, as SQL.
 *
 * Returned as a fragment plus its parameters rather than as a boolean, because the
 * restriction has to be applied *in the query*. Filtering after the fact means the rows
 * were already read, which is how a drill-down leaks a lead an operator may not see.
 */
export function leadScopeClause(
  identity: AdminIdentity,
  alias = 'i',
  nextParam = 1,
): { sql: string; values: unknown[] } {
  if (identity.leadScope === 'all' || identity.permissions.has('leads.view_all')) {
    return { sql: 'TRUE', values: [] };
  }
  if (identity.leadScope === 'unassigned') {
    return {
      sql: `(${alias}.assigned_to = $${nextParam} OR ${alias}.assigned_to IS NULL)`,
      values: [identity.id],
    };
  }
  return { sql: `${alias}.assigned_to = $${nextParam}`, values: [identity.id] };
}

/**
 * GP-08.1 — the aggregate (company-wide vs scoped) filter for counted figures.
 *
 * A total is information too. Before this, every dashboard counter was company-wide for
 * anyone holding `dashboard.view`, while every record list beneath it was scoped — so an
 * operator who could open three leads was told how many hundred the business had.
 *
 * The rule now, and it is one rule rather than a second authorization system: a counted
 * figure is company-wide only when the viewer holds `dashboard.company_metrics`
 * (the owner holds every permission, so the owner always does). Otherwise the figure is
 * counted inside exactly the same record scope that decides which leads the viewer may
 * open — `leadScopeClause`.
 *
 * GP-08.2-R — what that does **not** mean. A counter and the list beneath it each use their
 * own authorized scope. They agree whenever those scopes are identical, and they
 * deliberately differ when company-wide figures are granted without company-wide record
 * access: the counter then speaks for the business while the list still speaks only for the
 * records this administrator may open. Making the list match the counter would be the
 * defect, not the fix.
 *
 * An administrator whose record scope is already every lead is unaffected: their scope
 * fragment is the constant `TRUE`, which is what company-wide means. Nothing was granted
 * to them; their scope simply has no narrower reading.
 *
 * It is deliberately *not* the other way round: holding this permission widens counted
 * figures and nothing else. It opens no lead, no customer detail, no attachment and no
 * message — those stay with `leads.view`, `leads.files`, `comms.view` and record scope.
 */
export function seesCompanyMetrics(identity: AdminIdentity | null): boolean {
  return can(identity, 'dashboard.company_metrics');
}

/**
 * The scope fragment a counted figure must be written against.
 *
 * `companyWide` is returned beside the SQL so a screen can *say* which it is showing.
 * A figure whose scope is not labelled is a figure two people will read differently.
 */
export function aggregateScopeClause(
  identity: AdminIdentity,
  alias = 'i',
  nextParam = 1,
): { sql: string; values: unknown[]; companyWide: boolean; viewerId: number } {
  if (seesCompanyMetrics(identity)) return { sql: 'TRUE', values: [], companyWide: true, viewerId: identity.id };
  const scope = leadScopeClause(identity, alias, nextParam);
  return { ...scope, companyWide: scope.sql === 'TRUE', viewerId: identity.id };
}

/**
 * GP-08.2-R — the scope fragment a **record-bearing** query must be written against.
 *
 * This is `leadScopeClause` under a name a query boundary can insist on. The distinction it
 * carries is the whole point: `aggregateScopeClause` may answer `TRUE` for an administrator
 * whose record scope is narrow, because `dashboard.company_metrics` widens *counted figures*
 * and nothing else. A query that returns rows carrying a lead id, a reference code, a
 * customer name, a task detail, a message or attachment metadata must never be filtered by
 * that fragment.
 *
 * The two shapes are deliberately not interchangeable to the type checker: a `RecordScope`
 * carries `kind: 'record'` and no `companyWide`, so neither can be passed where the other is
 * expected. A record-bearing query therefore cannot be handed an aggregate scope by
 * accident, which is exactly how the GP-08.2 defect arose.
 */
export type RecordScope = { sql: string; values: unknown[]; kind: 'record' };

export function recordScopeClause(identity: AdminIdentity, alias = 'i', nextParam = 1): RecordScope {
  const scope = leadScopeClause(identity, alias, nextParam);
  return { sql: scope.sql, values: scope.values, kind: 'record' };
}

/** Whether this administrator may open one specific lead. One query, no row returned. */
export async function canReachLead(identity: AdminIdentity, inquiryId: number): Promise<boolean> {
  if (!can(identity, 'leads.view')) return false;
  const scope = leadScopeClause(identity, 'i', 2);
  const row = await queryOne<{ ok: boolean }>(
    `SELECT TRUE AS ok FROM inquiries i WHERE i.id = $1 AND ${scope.sql}`,
    [inquiryId, ...scope.values],
  );
  return row?.ok === true;
}

/** Bumps the session epoch, which invalidates every cookie issued for this account. */
export async function revokeSessions(adminId: number): Promise<void> {
  await query('UPDATE admins SET session_epoch = session_epoch + 1, updated_at = now() WHERE id = $1', [adminId]);
}
