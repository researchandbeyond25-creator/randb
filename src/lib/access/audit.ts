import { query } from '../db';
import type { AdminIdentity } from './session';

/**
 * GP-07.4 — the administrative audit trail.
 *
 * One writer, so the shape of an entry is decided once. What goes in:
 *
 *   actor, action, resource type, resource id, outcome, and a short sentence.
 *
 * What never goes in, enforced by this module keeping no other parameter: customer
 * records, message bodies, attachments, passwords, tokens, session cookies, or a
 * serialised copy of the row that changed. The audit trail answers "who changed what, and
 * did it work". Reconstructing the old value is the job of the domain's own history —
 * `lead_activities`, `email_template_revisions`, `url_redirect_revisions` — which is why
 * those exist separately rather than being folded in here.
 *
 * Writing is best-effort by design. An audit failure must not roll back the action it was
 * describing: losing the record of a change is bad, but refusing a legitimate change
 * because the log is unavailable is worse, and the failure is visible in the server log.
 */

export type AuditOutcome = 'ok' | 'denied' | 'failed';

export type AuditEntry = {
  identity: Pick<AdminIdentity, 'id' | 'name' | 'email'> | null;
  action: string;
  resourceType: string;
  resourceId?: string | number | null;
  outcome?: AuditOutcome;
  summary?: string;
};

/** Trimmed to the column bound rather than relying on the CHECK to reject it. */
const bounded = (value: string, max: number) => (value.length <= max ? value : `${value.slice(0, max - 1)}…`);

export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await query(
      `INSERT INTO admin_audit_log (actor_id, actor_label, action, resource_type, resource_id, outcome, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        entry.identity?.id ?? null,
        // Kept alongside the id so the entry still names the actor after the account is
        // deleted and the foreign key is set to null.
        bounded(entry.identity ? `${entry.identity.name} <${entry.identity.email}>` : 'system', 200),
        entry.action,
        entry.resourceType,
        bounded(String(entry.resourceId ?? ''), 120),
        entry.outcome ?? 'ok',
        bounded(entry.summary ?? '', 1000),
      ],
    );
  } catch (error) {
    console.error('[audit] entry not written:', error instanceof Error ? error.message : 'unknown error');
  }
}

export type AuditRow = {
  id: string;
  occurred_at: string;
  actor_id: number | null;
  actor_label: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: AuditOutcome;
  summary: string;
};

export type AuditFilter = {
  action?: string;
  resourceType?: string;
  actorId?: number;
  outcome?: AuditOutcome;
  limit?: number;
  offset?: number;
};

/** Bounded read. There is no "all entries" query: the page size is capped here. */
export async function auditEntries(filter: AuditFilter = {}): Promise<AuditRow[]> {
  const where: string[] = ['TRUE'];
  const values: unknown[] = [];
  if (filter.action) {
    values.push(filter.action);
    where.push(`action = $${values.length}`);
  }
  if (filter.resourceType) {
    values.push(filter.resourceType);
    where.push(`resource_type = $${values.length}`);
  }
  if (typeof filter.actorId === 'number') {
    values.push(filter.actorId);
    where.push(`actor_id = $${values.length}`);
  }
  if (filter.outcome) {
    values.push(filter.outcome);
    where.push(`outcome = $${values.length}`);
  }
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const offset = Math.max(filter.offset ?? 0, 0);
  values.push(limit, offset);
  return query<AuditRow>(
    `SELECT id, occurred_at, actor_id, actor_label, action, resource_type, resource_id, outcome, summary
       FROM admin_audit_log
      WHERE ${where.join(' AND ')}
      ORDER BY occurred_at DESC, id DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
}

export async function auditCount(filter: AuditFilter = {}): Promise<number> {
  const where: string[] = ['TRUE'];
  const values: unknown[] = [];
  if (filter.action) {
    values.push(filter.action);
    where.push(`action = $${values.length}`);
  }
  if (filter.resourceType) {
    values.push(filter.resourceType);
    where.push(`resource_type = $${values.length}`);
  }
  if (typeof filter.actorId === 'number') {
    values.push(filter.actorId);
    where.push(`actor_id = $${values.length}`);
  }
  if (filter.outcome) {
    values.push(filter.outcome);
    where.push(`outcome = $${values.length}`);
  }
  const rows = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM admin_audit_log WHERE ${where.join(' AND ')}`,
    values,
  );
  return rows[0]?.n ?? 0;
}

/** The distinct actions present, for the filter control. Bounded by the enum-like shape. */
export async function auditActions(): Promise<string[]> {
  const rows = await query<{ action: string }>(
    'SELECT DISTINCT action FROM admin_audit_log ORDER BY action LIMIT 200',
  );
  return rows.map((r) => r.action);
}
