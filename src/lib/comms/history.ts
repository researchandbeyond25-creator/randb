import { query, queryOne } from '../db';
import { leadScopeClause, type AdminIdentity } from '../access/session';

/**
 * GP-07.3 — the communication centre's reading side.
 *
 * ## Two sources, kept apart
 *
 * `lead_notifications` (GP-04) records the two **automatic** emails an enquiry triggers.
 * `lead_communications` (GP-07) records what the team did **deliberately**. They are
 * different things and this module never adds them into one "messages sent" figure: an
 * automatic acknowledgement is the system working; a follow-up is a person working.
 *
 * ## What each status is allowed to mean
 *
 *   * `accepted` / `sent` — an SMTP server took the message. Nothing more.
 *   * `failed` — the transport refused it, with a category.
 *   * `not_configured` — there was no mail server to hand it to.
 *   * `no_recipient` — the lead had no usable address.
 *   * `not_applicable` — nothing was transmitted at all. Every manual log and every
 *     clicked contact link has this status, because clicking a WhatsApp link opens
 *     WhatsApp and sends nothing.
 *
 * Every row carries the lead-scope restriction of the administrator reading it, so an
 * operator who may only see their own leads cannot read another operator's correspondence
 * through this screen.
 */

export type CommunicationRow = {
  id: number;
  inquiry_id: number | null;
  ref_code: string | null;
  lead_name: string | null;
  kind: 'manual_log' | 'email' | 'contact_link';
  channel: string;
  direction: string;
  purpose: string;
  template_key: string | null;
  subject: string;
  recipient: string;
  locale: string;
  delivery_status: string;
  failure_category: string;
  transport: string;
  actor_label: string;
  occurred_at: string;
};

export type CommunicationFilters = {
  viewer: AdminIdentity;
  kind?: string;
  status?: string;
  inquiryId?: number;
  page?: number;
  pageSize?: number;
};

function where(filters: CommunicationFilters): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const clauses: string[] = [];

  // The scope clause joins through the inquiry, so a communication whose lead is out of
  // scope is not returned even though the communication row itself has no owner.
  const scope = leadScopeClause(filters.viewer, 'i', values.length + 1);
  if (scope.sql !== 'TRUE') {
    clauses.push(scope.sql);
    values.push(...scope.values);
  }
  if (filters.kind) {
    values.push(filters.kind);
    clauses.push(`c.kind = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    clauses.push(`c.delivery_status = $${values.length}`);
  }
  if (filters.inquiryId) {
    values.push(filters.inquiryId);
    clauses.push(`c.inquiry_id = $${values.length}`);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', values };
}

export async function communications(filters: CommunicationFilters): Promise<CommunicationRow[]> {
  const { sql, values } = where(filters);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 50, 1), 100);
  const page = Math.max(filters.page ?? 1, 1);
  values.push(pageSize, (page - 1) * pageSize);
  return query<CommunicationRow>(
    `SELECT c.id, c.inquiry_id, i.ref_code, i.name AS lead_name, c.kind, c.channel, c.direction,
            c.purpose, c.template_key, c.subject, c.recipient, c.locale, c.delivery_status,
            c.failure_category, c.transport, c.actor_label, c.occurred_at
       FROM lead_communications c
       LEFT JOIN inquiries i ON i.id = c.inquiry_id
       ${sql}
      ORDER BY c.occurred_at DESC, c.id DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  ).catch(() => []);
}

export async function communicationCount(filters: CommunicationFilters): Promise<number> {
  const { sql, values } = where(filters);
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM lead_communications c
       LEFT JOIN inquiries i ON i.id = c.inquiry_id ${sql}`,
    values,
  ).catch(() => null);
  return row?.n ?? 0;
}

export type CommunicationSummary = {
  /** Deliberate messages this system handed to a transport, by status. */
  emails: Record<string, number>;
  /** Notes about something that happened outside this system. */
  manualLogs: number;
  /** Contact links an administrator opened. Opening one sends nothing. */
  contactLinks: number;
  /** The two automatic enquiry emails, from the GP-04 table, by status. */
  automatic: Record<string, number>;
  /** Sends that failed and have not been followed by a successful one for the same lead. */
  unresolvedFailures: number;
};

/** Just the lead-scope restriction, for queries that take no other filter. */
function scopeOnly(viewer: AdminIdentity): { sql: string; values: unknown[] } {
  const scope = leadScopeClause(viewer, 'i', 1);
  return scope.sql === 'TRUE' ? { sql: '', values: [] } : { sql: `WHERE ${scope.sql}`, values: scope.values };
}

export async function communicationSummary(viewer: AdminIdentity): Promise<CommunicationSummary> {
  const { sql, values } = scopeOnly(viewer);

  const byStatus = await query<{ kind: string; delivery_status: string; n: number }>(
    `SELECT c.kind, c.delivery_status, COUNT(*)::int AS n
       FROM lead_communications c
       LEFT JOIN inquiries i ON i.id = c.inquiry_id
       ${sql}
      GROUP BY c.kind, c.delivery_status`,
    values,
  ).catch(() => []);

  const emails: Record<string, number> = {};
  let manualLogs = 0;
  let contactLinks = 0;
  for (const row of byStatus) {
    if (row.kind === 'email') emails[row.delivery_status] = (emails[row.delivery_status] ?? 0) + row.n;
    else if (row.kind === 'manual_log') manualLogs += row.n;
    else contactLinks += row.n;
  }

  // The automatic emails are counted from their own table and are never merged into the
  // figures above. `lead_notifications` has no per-lead scope column, so the same join and
  // the same scope clause apply.
  const automaticRows = await query<{ status: string; n: number }>(
    `SELECT n.status, COUNT(*)::int AS n
       FROM lead_notifications n
       JOIN inquiries i ON i.id = n.inquiry_id
       ${sql}
      GROUP BY n.status`,
    values,
  ).catch(() => []);
  const automatic: Record<string, number> = {};
  for (const row of automaticRows) automatic[row.status] = row.n;

  const unresolved = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n
       FROM lead_communications c
       LEFT JOIN inquiries i ON i.id = c.inquiry_id
       ${sql ? `${sql} AND` : 'WHERE'} c.delivery_status = 'failed'
        AND NOT EXISTS (
          SELECT 1 FROM lead_communications later
           WHERE later.inquiry_id = c.inquiry_id
             AND later.delivery_status = 'accepted'
             AND later.occurred_at > c.occurred_at
        )`,
    values,
  ).catch(() => null);

  return { emails, manualLogs, contactLinks, automatic, unresolvedFailures: unresolved?.n ?? 0 };
}

/** One lead's correspondence, for the lead detail screen. */
export async function communicationsForLead(viewer: AdminIdentity, inquiryId: number): Promise<CommunicationRow[]> {
  return communications({ viewer, inquiryId, pageSize: 50 });
}

/**
 * Records that an administrator opened a contact link.
 *
 * This is the honest version of "message a lead on WhatsApp": the panel can record that
 * somebody clicked the link, and that is all it knows. Whether a message was then written
 * and sent happened in another application, which is why the row's `kind` is
 * `contact_link` and its delivery status is `not_applicable` — a constraint in migration
 * 0009 refuses anything else.
 */
export async function recordContactLink(input: {
  identity: AdminIdentity;
  inquiryId: number;
  channel: 'whatsapp' | 'phone' | 'email';
  target: string;
}): Promise<void> {
  await query(
    `INSERT INTO lead_communications
       (inquiry_id, kind, channel, direction, purpose, subject, recipient, delivery_status,
        transport, actor_admin_id, actor_label)
     VALUES ($1, 'contact_link', $2, 'outbound', 'general', $3, $4, 'not_applicable', 'none', $5, $6)`,
    [
      input.inquiryId,
      input.channel,
      `Opened a ${input.channel} link`,
      input.target.slice(0, 254),
      input.identity.id,
      input.identity.name,
    ],
  ).catch(() => undefined);
}
