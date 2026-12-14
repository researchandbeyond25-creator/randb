import type { PoolClient } from 'pg';
import { query } from '../db';

/**
 * GP-05 — the lead activity timeline.
 *
 * Every state change the CRM makes writes a row here, in the same transaction as the
 * change itself. That is the point: a stage move that succeeded while its timeline entry
 * failed would leave a lead whose history lies about it, so the two either both happen or
 * neither does.
 *
 * Rows are only ever inserted. Nothing in the application updates or deletes an activity,
 * because a history that can be edited afterwards is not a history. The one exception is
 * the database's own `ON DELETE CASCADE`: deleting a lead at the customer's request takes
 * its timeline with it, which is a privacy requirement rather than a correction.
 */

export const ACTIVITY_TYPES = [
  'inquiry_received',
  'assigned',
  'unassigned',
  'stage_changed',
  'priority_changed',
  'qualification_updated',
  'note_added',
  'task_created',
  'task_rescheduled',
  'task_completed',
  'task_cancelled',
  'contact_attempt',
  'customer_response',
  'quotation_discussed',
  'converted',
  'closed',
  'reopened',
  'notification',
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** How each event reads in the timeline, and whether a person or the server caused it. */
export const ACTIVITY_META: Record<ActivityType, { label: string; icon: 'inbox' | 'user' | 'flag' | 'check' | 'note' | 'clock' | 'phone' | 'mail' | 'star'; manual: boolean }> = {
  inquiry_received: { label: 'Inquiry received', icon: 'inbox', manual: false },
  assigned: { label: 'Assigned', icon: 'user', manual: false },
  unassigned: { label: 'Unassigned', icon: 'user', manual: false },
  stage_changed: { label: 'Stage changed', icon: 'flag', manual: false },
  priority_changed: { label: 'Priority changed', icon: 'flag', manual: false },
  qualification_updated: { label: 'Qualification updated', icon: 'star', manual: false },
  note_added: { label: 'Note added', icon: 'note', manual: true },
  task_created: { label: 'Follow-up scheduled', icon: 'clock', manual: false },
  task_rescheduled: { label: 'Follow-up rescheduled', icon: 'clock', manual: false },
  task_completed: { label: 'Follow-up completed', icon: 'check', manual: false },
  task_cancelled: { label: 'Follow-up cancelled', icon: 'clock', manual: false },
  contact_attempt: { label: 'Contact attempt', icon: 'phone', manual: true },
  customer_response: { label: 'Customer responded', icon: 'mail', manual: true },
  quotation_discussed: { label: 'Quotation discussed', icon: 'note', manual: true },
  converted: { label: 'Converted', icon: 'check', manual: false },
  closed: { label: 'Closed', icon: 'flag', manual: false },
  reopened: { label: 'Reopened', icon: 'flag', manual: false },
  notification: { label: 'Notification', icon: 'mail', manual: false },
};

export type Activity = {
  id: number;
  inquiry_id: number;
  type: ActivityType;
  actor_admin_id: number | null;
  actor_label: string;
  is_system: boolean;
  note: string;
  detail: Record<string, unknown>;
  occurred_at: Date;
};

export type RecordActivity = {
  inquiryId: number;
  type: ActivityType;
  /** The administrator who caused it, when a person did. */
  actor?: { id: number; name: string } | null;
  /**
   * Whether the server observed this or a person asserted it.
   *
   * This is the distinction the brief insists on and the timeline shows: "stage changed"
   * is something the system did and can vouch for, while "I phoned them" is something an
   * administrator says happened. Opening WhatsApp is not evidence that a message was
   * sent, so a manual record is labelled as a record, not as a delivery.
   */
  manual?: boolean;
  note?: string;
  detail?: Record<string, unknown>;
  /** Non-null makes the event at-most-once per lead and type. */
  dedupeKey?: string | null;
  occurredAt?: Date;
};

/**
 * Appends one activity.
 *
 * Takes an optional transaction client so a caller can write the change and its history
 * atomically; without one it uses the pool, which is right for a standalone note.
 *
 * `ON CONFLICT DO NOTHING` makes a deduplicated event idempotent rather than an error: a
 * double-submitted form should leave one entry, not fail.
 */
export async function recordActivity(input: RecordActivity, db?: PoolClient): Promise<void> {
  const run = db
    ? (text: string, params: unknown[]) => db.query(text, params)
    : (text: string, params: unknown[]) => query(text, params);
  const manual = input.manual ?? ACTIVITY_META[input.type].manual;
  await run(
    `INSERT INTO lead_activities
       (inquiry_id, type, actor_admin_id, actor_label, is_system, note, detail, dedupe_key, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, COALESCE($9, now()))
     ON CONFLICT DO NOTHING`,
    [
      input.inquiryId,
      input.type,
      input.actor?.id ?? null,
      input.actor?.name ?? '',
      !manual,
      (input.note ?? '').slice(0, 5000),
      JSON.stringify(input.detail ?? {}),
      input.dedupeKey ?? null,
      input.occurredAt ?? null,
    ],
  );
}

export async function activityFor(inquiryId: number, limit = 200): Promise<Activity[]> {
  return query<Activity>(
    `SELECT id, inquiry_id, type, actor_admin_id, actor_label, is_system, note, detail, occurred_at
       FROM lead_activities
      WHERE inquiry_id = $1
      ORDER BY occurred_at DESC, id DESC
      LIMIT $2`,
    [inquiryId, limit],
  );
}

/** A one-line summary of an activity, built from its structured detail. */
export function describeActivity(activity: Pick<Activity, 'type' | 'detail' | 'note'>): string {
  const d = activity.detail ?? {};
  const str = (key: string): string => (typeof d[key] === 'string' ? (d[key] as string) : '');
  switch (activity.type) {
    case 'stage_changed':
      return str('from_label') && str('to_label') ? `${str('from_label')} → ${str('to_label')}` : '';
    case 'assigned':
      return str('to_name') ? `to ${str('to_name')}` : '';
    case 'priority_changed':
      return str('from_label') && str('to_label') ? `${str('from_label')} → ${str('to_label')}` : '';
    case 'qualification_updated':
      return typeof d.score === 'number' ? `score ${d.score}` : 'score cleared';
    case 'task_created':
    case 'task_rescheduled':
    case 'task_completed':
    case 'task_cancelled':
      return str('title');
    case 'contact_attempt':
      return str('channel_label') || str('channel');
    case 'notification':
      return `${str('type_label') || str('notification_type')} — ${str('status_label') || str('status')}`;
    case 'closed':
    case 'reopened':
      return str('to_label');
    default:
      return '';
  }
}
