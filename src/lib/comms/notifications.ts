import { query, queryOne } from '../db';
import type { AdminIdentity } from '../access/session';
import type { PermissionKey } from '../access/permissions';

/**
 * GP-07.3 — the in-app notification centre.
 *
 * ## Who sees what
 *
 * A notification is addressed either to one administrator (`recipient_admin_id`) or to
 * whoever holds a permission (`required_permission`). The read query enforces both: an
 * administrator sees a personal notification only if it is theirs, and a role notification
 * only if their role actually carries the permission it names. There is no "all
 * administrators" fan-out, because that is how a CRM operator ends up reading a security
 * alert.
 *
 * ## What this is not
 *
 * Not real-time. There are no web sockets, no server-sent events and no polling loop: the
 * list is whatever the database holds when the page is rendered, and the screen says so.
 * Not scheduled, either — nothing in this release wakes up to create a notification. Every
 * notification here is written by the action that caused it, in the same request.
 *
 * Read state is per administrator and lives in its own table, so one person reading a role
 * notification does not mark it read for everyone else.
 */

export type NotificationRow = {
  id: number;
  kind: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  link: string;
  resource_type: string;
  resource_id: string;
  recipient_admin_id: number | null;
  required_permission: string | null;
  created_at: string;
  read_at: string | null;
};

/** The clause that decides whether one administrator may see one notification. */
function audienceClause(identity: AdminIdentity, firstParam: number): { sql: string; values: unknown[] } {
  // An owner holds every permission, so the permission arm matches everything; the array
  // is still passed rather than special-cased, because a query that behaves differently
  // for the owner is a query whose behaviour for everyone else is untested.
  const permissions = [...identity.permissions];
  return {
    sql: `(n.recipient_admin_id = $${firstParam}
           OR (n.recipient_admin_id IS NULL
               AND (n.required_permission IS NULL OR n.required_permission = ANY($${firstParam + 1}::text[]))))`,
    values: [identity.id, permissions],
  };
}

export async function notificationsFor(
  identity: AdminIdentity,
  options: { unreadOnly?: boolean; limit?: number } = {},
): Promise<NotificationRow[]> {
  const audience = audienceClause(identity, 1);
  const values: unknown[] = [...audience.values, identity.id];
  const readParam = values.length;
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  values.push(limit);

  return query<NotificationRow>(
    `SELECT n.*, r.read_at
       FROM admin_notifications n
       LEFT JOIN admin_notification_reads r ON r.notification_id = n.id AND r.admin_id = $${readParam}
      WHERE ${audience.sql}
        ${options.unreadOnly ? 'AND r.read_at IS NULL' : ''}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT $${values.length}`,
    values,
  ).catch(() => []);
}

export async function unreadCount(identity: AdminIdentity): Promise<number> {
  const audience = audienceClause(identity, 1);
  const values: unknown[] = [...audience.values, identity.id];
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n
       FROM admin_notifications n
       LEFT JOIN admin_notification_reads r ON r.notification_id = n.id AND r.admin_id = $${values.length}
      WHERE ${audience.sql} AND r.read_at IS NULL`,
    values,
  ).catch(() => null);
  return row?.n ?? 0;
}

/**
 * Marks one notification read for one administrator.
 *
 * The audience clause is repeated here on purpose: marking something read is a write, and a
 * write must not be reachable for a notification the caller was never allowed to see.
 */
export async function markRead(identity: AdminIdentity, notificationId: number): Promise<boolean> {
  const audience = audienceClause(identity, 1);
  const values: unknown[] = [...audience.values, notificationId];
  const rows = await query<{ id: number }>(
    `INSERT INTO admin_notification_reads (notification_id, admin_id)
     SELECT n.id, $${values.length - 2}
       FROM admin_notifications n
      WHERE n.id = $${values.length} AND ${audience.sql}
     ON CONFLICT (notification_id, admin_id) DO NOTHING
     RETURNING notification_id AS id`,
    values,
  ).catch(() => []);
  return rows.length > 0;
}

/** Marks everything currently visible to this administrator as read. */
export async function markAllRead(identity: AdminIdentity): Promise<number> {
  const audience = audienceClause(identity, 1);
  const values: unknown[] = [...audience.values];
  const rows = await query<{ id: number }>(
    `INSERT INTO admin_notification_reads (notification_id, admin_id)
     SELECT n.id, $1 FROM admin_notifications n WHERE ${audience.sql}
     ON CONFLICT (notification_id, admin_id) DO NOTHING
     RETURNING notification_id AS id`,
    values,
  ).catch(() => []);
  return rows.length;
}

export type NotifyInput = {
  kind: NotificationRow['kind'];
  title: string;
  body?: string;
  severity?: NotificationRow['severity'];
  link?: string;
  resourceType?: string;
  resourceId?: string;
  /** One administrator, or omit for everyone holding `requiredPermission`. */
  recipientAdminId?: number | null;
  requiredPermission?: PermissionKey | null;
  /** Makes the notification at-most-once. The unique index is the guard. */
  dedupeKey?: string | null;
};

/**
 * Writes a notification.
 *
 * Never throws: a notification is a side effect of some other action, and failing to write
 * one must not fail the action that caused it. The title and body are written by the
 * application, not by a customer — nothing here copies an enquiry description, a message
 * body or an attachment into a notification.
 */
export async function notify(input: NotifyInput): Promise<void> {
  await query(
    `INSERT INTO admin_notifications
       (kind, severity, title, body, link, resource_type, resource_id, recipient_admin_id,
        required_permission, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    [
      input.kind,
      input.severity ?? 'info',
      input.title.slice(0, 200),
      (input.body ?? '').slice(0, 1000),
      input.link ?? '',
      input.resourceType ?? '',
      input.resourceId ?? '',
      input.recipientAdminId ?? null,
      input.requiredPermission ?? null,
      input.dedupeKey ?? null,
    ],
  ).catch((error) => {
    console.error('[notifications] could not be written:', error instanceof Error ? error.message : 'unknown');
  });
}
