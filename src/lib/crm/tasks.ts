import type { RecordScope } from '../access/session';
import { query, queryOne } from '../db';
import { BUSINESS_TZ } from './leads';
import type { MetricScope } from './metrics';

/**
 * GP-05 — follow-up tasks.
 *
 * A follow-up is a promise to do something on a date, so the honest parts of this module
 * are about time and about what the system can and cannot promise in return.
 *
 * **Time.** Every "today", "overdue" and "upcoming" boundary is computed by Postgres in
 * Asia/Dhaka. Nothing asks the browser what day it is: an administrator opening the panel
 * on a laptop still set to UTC must see the same "due today" list as the owner in Dhaka,
 * and a date comparison done in the browser's timezone would quietly disagree by a day.
 *
 * **What this is not.** These are in-app reminders. Nothing here sends a scheduled email,
 * SMS or WhatsApp message when a task falls due, because this application has no
 * background worker, no scheduler and no queue — it is a request-driven Next.js server.
 * Claiming automatic reminders would be claiming infrastructure that does not exist, and
 * building that infrastructure is a project of its own, explicitly out of GP-05's scope.
 * So a due task is visible, counted and badged, and that is stated plainly on the screen.
 */

export const TASK_CHANNELS = [
  { value: 'phone', label: 'Phone call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'telegram', label: 'Telegram' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'other', label: 'Other' },
] as const;

export type TaskChannel = (typeof TASK_CHANNELS)[number]['value'];

export function isTaskChannel(value: unknown): value is TaskChannel {
  return typeof value === 'string' && TASK_CHANNELS.some((c) => c.value === value);
}

export function channelLabel(value: string): string {
  return TASK_CHANNELS.find((c) => c.value === value)?.label ?? value;
}

export const TASK_STATUSES = [
  { value: 'pending', label: 'Pending', tone: 'info' as const },
  { value: 'completed', label: 'Completed', tone: 'success' as const },
  { value: 'cancelled', label: 'Cancelled', tone: 'neutral' as const },
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number]['value'];

export type Task = {
  id: number;
  inquiry_id: number;
  title: string;
  due_at: Date;
  channel: string;
  priority: string;
  note: string;
  status: TaskStatus;
  assigned_to: number | null;
  assigned_name: string | null;
  completed_at: Date | null;
  outcome: string;
  created_at: Date;
  /** Computed by the database, in the business timezone. */
  is_overdue: boolean;
  is_due_today: boolean;
};

export type TaskWithLead = Task & {
  ref_code: string;
  lead_name: string;
  lead_stage: string;
  lead_id: number;
};

const TASK_COLUMNS = `
  t.id, t.inquiry_id, t.title, t.due_at, t.channel, t.priority, t.note, t.status,
  t.assigned_to, ad.name AS assigned_name, t.completed_at, t.outcome, t.created_at,
  (t.status = 'pending' AND t.due_at < now()) AS is_overdue,
  ((t.due_at AT TIME ZONE '${BUSINESS_TZ}')::date = (now() AT TIME ZONE '${BUSINESS_TZ}')::date) AS is_due_today`;

export async function tasksFor(inquiryId: number): Promise<Task[]> {
  return query<Task>(
    `SELECT ${TASK_COLUMNS}
       FROM lead_tasks t LEFT JOIN admins ad ON ad.id = t.assigned_to
      WHERE t.inquiry_id = $1
      ORDER BY (t.status = 'pending') DESC, t.due_at ASC, t.id ASC`,
    [inquiryId],
  );
}

export async function taskById(id: number): Promise<Task | null> {
  return queryOne<Task>(
    `SELECT ${TASK_COLUMNS}
       FROM lead_tasks t LEFT JOIN admins ad ON ad.id = t.assigned_to
      WHERE t.id = $1`,
    [id],
  );
}

export const TASK_VIEWS = [
  { value: 'today', label: 'Due today' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

export type TaskView = (typeof TASK_VIEWS)[number]['value'];

export function isTaskView(value: unknown): value is TaskView {
  return typeof value === 'string' && TASK_VIEWS.some((v) => v.value === value);
}

/**
 * The clause behind each view.
 *
 * "Overdue" is strictly in the past and still pending; "due today" is today in Dhaka,
 * whether or not the hour has passed. A task due at 09:00 today and not yet done is both
 * due today and overdue, and the screens show it under both — which is the truthful
 * answer and the one that gets it dealt with.
 */
const VIEW_SQL: Record<TaskView, string> = {
  today: `t.status = 'pending' AND (t.due_at AT TIME ZONE '${BUSINESS_TZ}')::date = (now() AT TIME ZONE '${BUSINESS_TZ}')::date`,
  overdue: `t.status = 'pending' AND t.due_at < now()`,
  upcoming: `t.status = 'pending' AND (t.due_at AT TIME ZONE '${BUSINESS_TZ}')::date > (now() AT TIME ZONE '${BUSINESS_TZ}')::date`,
  completed: `t.status = 'completed'`,
  cancelled: `t.status = 'cancelled'`,
};

/**
 * The follow-up rows themselves.
 *
 * GP-08.2-R — this is a **record-bearing** query: every row carries `i.ref_code`, the
 * customer's name, the lead's stage and its id. It therefore takes a {@link RecordScope} and
 * nothing else. An aggregate scope cannot be passed here — it has no `kind: 'record'` — and
 * that is the correction: until GP-08.2-R this function accepted the aggregate scope and
 * skipped filtering entirely whenever it reported `companyWide`, so an administrator holding
 * `dashboard.company_metrics` with a narrow record scope was shown other administrators'
 * leads by name and reference. Counting those follow-ups company-wide is allowed
 * ({@link taskCounts}); listing them is not.
 *
 * The caller must also hold the functional permission for lead records (`leads.view`); the
 * scope narrows which of them, it does not grant the right to any.
 */
export async function listTasks(
  view: TaskView,
  opts: { ownerId?: number | null; mineOnly?: boolean; limit?: number; scope?: RecordScope } = {},
): Promise<TaskWithLead[]> {
  const where = [VIEW_SQL[view]];
  const values: unknown[] = [];
  if (opts.mineOnly && opts.ownerId) {
    values.push(opts.ownerId);
    where.push(`t.assigned_to = $${values.length}`);
  }
  // GP-08.2-R — a follow-up carries its lead's reference, the customer's name and its stage,
  // so the list is filtered by the record scope that decides which leads the viewer may
  // open, always, with no company-wide exception. An administrator whose scope is already
  // every lead passes `TRUE` here and is unaffected. Omitting the scope entirely is left
  // possible only for callers that have no viewer at all (there are none in the panel); it
  // is not a way to widen one.
  if (opts.scope) {
    const offset = values.length;
    const shifted = opts.scope.sql.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + offset}`);
    where.push(shifted);
    values.push(...opts.scope.values);
  }
  const order = view === 'completed' || view === 'cancelled' ? 't.due_at DESC, t.id DESC' : 't.due_at ASC, t.id ASC';
  return query<TaskWithLead>(
    `SELECT ${TASK_COLUMNS}, i.ref_code, i.name AS lead_name, i.stage AS lead_stage, i.id AS lead_id
       FROM lead_tasks t
       JOIN inquiries i ON i.id = t.inquiry_id
       LEFT JOIN admins ad ON ad.id = t.assigned_to
      WHERE ${where.join(' AND ')}
      ORDER BY ${order}
      LIMIT ${Math.min(Math.max(1, opts.limit ?? 100), 200)}`,
    values,
  );
}

export type TaskCounts = Record<TaskView, number> & { mine_today: number; mine_overdue: number };

export async function taskCounts(ownerId?: number | null, scope?: MetricScope): Promise<TaskCounts> {
  // The counts are taken over the same set of follow-ups the viewer may see. `mine_*` is a
  // narrower, per-person figure and is unaffected by scope: it is already one person's own.
  const values: unknown[] = [ownerId ?? 0];
  let visible = 'TRUE';
  if (scope && !scope.companyWide) {
    const offset = values.length;
    visible = scope.sql.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + offset}`);
    values.push(...scope.values);
  }
  const row = await queryOne<TaskCounts>(
    `SELECT
       COUNT(*) FILTER (WHERE ${VIEW_SQL.today})::int     AS today,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.overdue})::int   AS overdue,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.upcoming})::int  AS upcoming,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.completed})::int AS completed,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.cancelled})::int AS cancelled,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.today} AND t.assigned_to = $1)::int   AS mine_today,
       COUNT(*) FILTER (WHERE ${VIEW_SQL.overdue} AND t.assigned_to = $1)::int AS mine_overdue
     FROM lead_tasks t
     JOIN inquiries i ON i.id = t.inquiry_id
     WHERE ${visible}`,
    values,
  );
  return (
    row ?? { today: 0, overdue: 0, upcoming: 0, completed: 0, cancelled: 0, mine_today: 0, mine_overdue: 0 }
  );
}

/**
 * Parses a `datetime-local` value into a timestamp in the business timezone.
 *
 * `<input type="datetime-local">` submits wall-clock text with no offset, e.g.
 * "2026-12-20T15:30". Handing that to `new Date()` interprets it in the **server's**
 * timezone, which is how a follow-up set for 3pm ends up stored six hours out. The value
 * is therefore passed to Postgres as text and converted there with
 * `AT TIME ZONE 'Asia/Dhaka'`, so 3pm means 3pm in the business's own day.
 */
export function parseDueAt(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const [date] = value.split('T');
  // Reject an impossible date such as 2026-02-31, which the regex alone allows.
  const probe = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(probe.valueOf()) || probe.toISOString().slice(0, 10) !== date) return null;
  return value;
}

/** The SQL fragment that turns a parsed local value into a timestamptz. */
export const DUE_AT_SQL = `($1::timestamp AT TIME ZONE '${BUSINESS_TZ}')`;

/** A sensible default for the date box: tomorrow, 10:00 Dhaka time. */
export async function defaultDueAt(): Promise<string> {
  const row = await queryOne<{ value: string }>(
    `SELECT to_char(
              ((now() AT TIME ZONE '${BUSINESS_TZ}')::date + 1) + time '10:00',
              'YYYY-MM-DD"T"HH24:MI'
            ) AS value`,
  );
  return row?.value ?? '';
}
