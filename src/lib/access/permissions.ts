import registry from '../../../db/access-registry.json';

/**
 * GP-07.4 — the permission registry, as the application sees it.
 *
 * The list itself lives in `db/access-registry.json` so that this module and
 * `scripts/sync-access.mjs` cannot disagree about which permissions exist. This file adds
 * the types and the lookups; it adds no permissions of its own.
 *
 * Two ideas are kept apart throughout GP-07 and they are worth stating once, here, next to
 * the types:
 *
 *   **A permission is a functional authority** — "may open the leads workspace", "may send
 *   an email". It answers *what kind of thing* an administrator may do.
 *
 *   **A lead scope is record-level reach** — "only leads assigned to me". It answers
 *   *which rows* the thing may be done to.
 *
 * Collapsing them is the mistake the brief calls out: being assigned a lead must not
 * become an administrative authority, and holding `leads.edit` must not mean holding every
 * lead. Both are checked, separately, on every lead-bearing path.
 */

export type PermissionKey = string;

export type PermissionDefinition = {
  key: PermissionKey;
  group: string;
  label: string;
  description: string;
  sensitive: boolean;
};

export type LeadScope = 'assigned' | 'unassigned' | 'all';

type RawPermission = {
  key: string;
  group: string;
  label: string;
  description?: string;
  sensitive?: boolean;
};

export const PERMISSION_GROUPS: { key: string; label: string }[] = registry.groups;

export const PERMISSIONS: PermissionDefinition[] = (registry.permissions as RawPermission[]).map((p) => ({
  key: p.key,
  group: p.group,
  label: p.label,
  description: p.description ?? '',
  sensitive: p.sensitive === true,
}));

const BY_KEY = new Map(PERMISSIONS.map((p) => [p.key, p]));

export const PERMISSION_KEYS: PermissionKey[] = PERMISSIONS.map((p) => p.key);

export function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === 'string' && BY_KEY.has(value);
}

export function permissionDefinition(key: string): PermissionDefinition | null {
  return BY_KEY.get(key) ?? null;
}

export function isSensitive(key: string): boolean {
  return BY_KEY.get(key)?.sensitive === true;
}

/** The preset grants, by role key. The owner role is absent on purpose — see the JSON. */
export const ROLE_PRESETS: Record<string, PermissionKey[]> = Object.fromEntries(
  Object.entries(registry.rolePresets as Record<string, unknown>)
    .filter(([key, value]) => key !== '$comment' && Array.isArray(value))
    .map(([key, value]) => [key, value as PermissionKey[]]),
);

export const LEAD_SCOPES: { key: LeadScope; label: string; description: string }[] =
  registry.leadScopes as { key: LeadScope; label: string; description: string }[];

export function isLeadScope(value: unknown): value is LeadScope {
  return value === 'assigned' || value === 'unassigned' || value === 'all';
}

/** Takes a plain string: the value usually arrives straight from a database column. */
export function leadScopeLabel(scope: string): string {
  return LEAD_SCOPES.find((s) => s.key === scope)?.label ?? scope;
}
