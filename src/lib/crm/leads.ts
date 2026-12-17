import { query, queryOne } from '../db';
import type { Attribution, LeadSource, Provenance } from './attribution';
import { BOARD_STAGES, isPriority, isStage, type Priority, type StageValue } from './lifecycle';
import { isInterestKind, isIntent, type InterestKind, type IntentValue } from './intents';
import { leadScopeClause, type AdminIdentity } from '../access/session';

/**
 * GP-05 — reading leads.
 *
 * Everything here filters, counts and pages **in SQL**. Customer records are the one table
 * that grows without limit, and the GP-03 inquiry list already established the rule:
 * sending every row to the browser to filter there gets slower with every lead and would
 * put the whole customer base in a page payload. The board does the same — it loads a
 * bounded number of cards per column, never "all open leads".
 */

export const BUSINESS_TZ = 'Asia/Dhaka';

/** Rows per page in the leads list. */
export const PAGE_SIZE = 20;
/** Cards loaded per board column before it says there are more. */
export const BOARD_COLUMN_LIMIT = 12;

export type LeadRow = {
  id: number;
  ref_code: string;
  name: string;
  email: string;
  phone: string;
  contact_method: string;
  service_title: string;
  budget_range: string;
  deadline: string | null;
  created_at: Date;
  stage: string;
  priority: string;
  score: number | null;
  score_source: string | null;
  /**
   * The seven answers, carried on every row so a list can show how much of the assessment
   * has been done beside the score it produced.
   *
   * It is one small JSONB object — at most seven short keys — and pages are bounded, so the
   * cost is far lower than the alternative: deriving the answered weight in SQL would mean a
   * second copy of the model's weights in a place that cannot be kept in step with
   * `src/lib/crm/scoring.ts`.
   */
  qualification: Record<string, unknown>;
  intent: string;
  interest_type: string | null;
  interest_id: number | null;
  interest_title: string;
  source: LeadSource;
  source_detail: string;
  assigned_to: number | null;
  assigned_name: string | null;
  next_follow_up_at: Date | null;
  first_contacted_at: Date | null;
  converted_at: Date | null;
  /** Whole days since the inquiry arrived, computed by the database. */
  age_days: number;
  open_tasks: number;
  overdue_tasks: number;
  utm_campaign: string;
  utm_source: string;
  provenance: Provenance;
};

export type LeadDetail = LeadRow & {
  description: string;
  lang: string;
  status: string;
  admin_note: string;
  service_id: number | null;
  stage_changed_at: Date | null;
  assigned_at: Date | null;
  qualified_at: Date | null;
  closed_at: Date | null;
  closed_reason: string;
  qualification_note: string;
  score_override_note: string;
  qualified_by: number | null;
  qualified_by_name: string | null;
  updated_at: Date;
};

/** The shared SELECT list, so the list, the board and the detail page cannot diverge. */
const LEAD_COLUMNS = `
  i.id, i.ref_code, i.name, i.email, i.phone, i.contact_method, i.service_title, i.budget_range,
  i.deadline, i.created_at, i.stage, i.priority, i.score, i.score_source, i.qualification, i.intent,
  i.interest_type, i.interest_id, i.interest_title, i.source, i.source_detail,
  i.assigned_to, a.name AS assigned_name, i.next_follow_up_at, i.first_contacted_at, i.converted_at,
  GREATEST(0, EXTRACT(DAY FROM now() - i.created_at)::int) AS age_days,
  (SELECT COUNT(*)::int FROM lead_tasks t WHERE t.inquiry_id = i.id AND t.status = 'pending') AS open_tasks,
  (SELECT COUNT(*)::int FROM lead_tasks t WHERE t.inquiry_id = i.id AND t.status = 'pending' AND t.due_at < now()) AS overdue_tasks,
  COALESCE(att.utm_campaign, '') AS utm_campaign,
  COALESCE(att.utm_source, '')   AS utm_source,
  COALESCE(att.provenance, 'unknown') AS provenance`;

const LEAD_FROM = `
  FROM inquiries i
  LEFT JOIN admins a          ON a.id = i.assigned_to
  LEFT JOIN lead_attribution att ON att.inquiry_id = i.id`;

export type LeadFilters = {
  /**
   * GP-07.4 — who is asking.
   *
   * Record-level reach is part of the WHERE clause, not a check applied to rows that have
   * already been read: an operator restricted to their own leads must not be able to reach
   * another's through a filter, a page number, a sort order or a count. Passing the viewer
   * through the filter object is what makes that structural — every query built here is
   * scoped, including the ones that only count.
   *
   * It is optional only so that a report which has already applied its own scope clause can
   * say so by leaving it out; an admin screen always passes it.
   */
  viewer?: AdminIdentity;
  q?: string;
  stage?: string;
  priority?: string;
  source?: string;
  campaign?: string;
  owner?: string;
  interest?: string;
  qualification?: string;
  followUp?: string;
  from?: string;
  to?: string;
  sort?: string;
};

export const SORTS = [
  { value: 'newest', label: 'Newest first', sql: 'i.created_at DESC, i.id DESC' },
  { value: 'oldest', label: 'Oldest first', sql: 'i.created_at ASC, i.id ASC' },
  { value: 'score', label: 'Highest score', sql: 'i.score DESC NULLS LAST, i.created_at DESC' },
  { value: 'priority', label: 'Priority', sql: "array_position(ARRAY['urgent','high','normal','low'], i.priority), i.created_at DESC" },
  { value: 'follow_up', label: 'Next follow-up', sql: 'i.next_follow_up_at ASC NULLS LAST, i.created_at DESC' },
  { value: 'stage', label: 'Pipeline stage', sql: "array_position($STAGES$, i.stage), i.created_at DESC" },
] as const;

export const QUALIFICATION_FILTERS = [
  { value: 'assessed', label: 'Assessed' },
  { value: 'unassessed', label: 'Not assessed' },
  { value: 'high', label: 'High readiness (70+)' },
  { value: 'developing', label: 'Developing (40–69)' },
  { value: 'low', label: 'Low readiness (0–39)' },
] as const;

export const FOLLOW_UP_FILTERS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'none', label: 'Nothing scheduled' },
] as const;

/**
 * Turns the query string into a parameterised WHERE clause.
 *
 * Every value is bound, never interpolated — including the ones that look like
 * enumerations. A stage arrives from the URL, and `stage = $3` with a value this function
 * has already checked against the lifecycle is both safe and gives Postgres a plannable
 * query.
 */
function buildWhere(f: LeadFilters): { sql: string; values: unknown[] } {
  const where: string[] = [];
  const values: unknown[] = [];
  const add = (clause: string, ...vals: unknown[]) => {
    values.push(...vals);
    where.push(clause);
  };

  // First, before any user-supplied filter: the viewer's own reach.
  if (f.viewer) {
    const scope = leadScopeClause(f.viewer, 'i', values.length + 1);
    if (scope.sql !== 'TRUE') add(scope.sql, ...scope.values);
  }

  if (f.q && f.q.trim()) {
    const like = `%${f.q.trim()}%`;
    values.push(like);
    const n = values.length;
    // Reference, name, email and phone only. Not the description: a free-text search
    // across what customers wrote would surface one client's words while looking for
    // another's, and the reference code is what the owner actually searches by.
    where.push(`(i.ref_code ILIKE $${n} OR i.name ILIKE $${n} OR i.email ILIKE $${n} OR i.phone ILIKE $${n})`);
  }
  if (isStage(f.stage)) add(`i.stage = $${values.length + 1}`, f.stage);
  else if (f.stage === 'open') where.push(`i.stage IN ('new','contacted','qualifying','qualified','proposal','negotiation','on_hold')`);
  else if (f.stage === 'active') where.push(`i.stage IN ('qualified','proposal','negotiation')`);
  else if (f.stage === 'closed') where.push(`i.stage IN ('converted','lost','disqualified','closed_unspecified')`);

  if (isPriority(f.priority)) add(`i.priority = $${values.length + 1}`, f.priority);
  if (f.source && ['campaign', 'referral', 'direct', 'manual', 'unknown'].includes(f.source)) {
    add(`i.source = $${values.length + 1}`, f.source);
  }
  if (f.campaign && f.campaign.trim()) add(`att.utm_campaign = $${values.length + 1}`, f.campaign.trim().slice(0, 150));
  if (f.owner === 'unassigned') where.push('i.assigned_to IS NULL');
  else if (f.owner && /^\d+$/.test(f.owner)) add(`i.assigned_to = $${values.length + 1}`, Number(f.owner));

  if (f.interest && isInterestKind(f.interest)) add(`i.interest_type = $${values.length + 1}`, f.interest);
  else if (f.interest && /^\d+$/.test(f.interest)) add(`i.service_id = $${values.length + 1}`, Number(f.interest));

  switch (f.qualification) {
    case 'assessed':
      where.push('i.score IS NOT NULL');
      break;
    case 'unassessed':
      where.push('i.score IS NULL');
      break;
    case 'high':
      where.push('i.score >= 70');
      break;
    case 'developing':
      where.push('i.score >= 40 AND i.score < 70');
      break;
    case 'low':
      where.push('i.score IS NOT NULL AND i.score < 40');
      break;
  }

  // Due dates are compared in the business timezone, in SQL. "Due today" must mean today
  // in Dhaka for every administrator, whatever timezone their laptop is set to.
  switch (f.followUp) {
    case 'overdue':
      where.push('i.next_follow_up_at IS NOT NULL AND i.next_follow_up_at < now()');
      break;
    case 'today':
      where.push(
        `i.next_follow_up_at IS NOT NULL AND (i.next_follow_up_at AT TIME ZONE '${BUSINESS_TZ}')::date = (now() AT TIME ZONE '${BUSINESS_TZ}')::date`,
      );
      break;
    case 'upcoming':
      where.push('i.next_follow_up_at IS NOT NULL AND i.next_follow_up_at >= now()');
      break;
    case 'none':
      where.push('i.next_follow_up_at IS NULL');
      break;
  }

  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) {
    add(`i.created_at >= ($${values.length + 1}::date AT TIME ZONE '${BUSINESS_TZ}')`, f.from);
  }
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) {
    // Inclusive of the end date: the owner picking 31 December means through the 31st.
    add(`i.created_at < (($${values.length + 1}::date + 1) AT TIME ZONE '${BUSINESS_TZ}')`, f.to);
  }

  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', values };
}

function orderBy(sort: string | undefined): string {
  const chosen = SORTS.find((s) => s.value === sort) ?? SORTS[0];
  return chosen.sql.replace('$STAGES$', `ARRAY[${BOARD_STAGES.map((s) => `'${s.value}'`).join(',')}]::text[]`);
}

export async function listLeads(
  filters: LeadFilters,
  page: number,
): Promise<{ rows: LeadRow[]; total: number; page: number; pages: number }> {
  const { sql: whereSql, values } = buildWhere(filters);
  const totalRow = await queryOne<{ n: number }>(`SELECT COUNT(*)::int AS n ${LEAD_FROM} ${whereSql}`, values);
  const total = totalRow?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const rows = await query<LeadRow>(
    `SELECT ${LEAD_COLUMNS} ${LEAD_FROM} ${whereSql}
      ORDER BY ${orderBy(filters.sort)}
      LIMIT ${PAGE_SIZE} OFFSET ${(current - 1) * PAGE_SIZE}`,
    values,
  );
  return { rows, total, page: current, pages };
}

/** Counts per stage for the filter chips, honouring every filter except the stage itself. */
export async function stageCounts(filters: LeadFilters): Promise<Record<string, number>> {
  const { sql, values } = buildWhere({ ...filters, stage: undefined });
  const rows = await query<{ stage: string; n: number }>(
    `SELECT i.stage, COUNT(*)::int AS n ${LEAD_FROM} ${sql} GROUP BY i.stage`,
    values,
  );
  const out: Record<string, number> = {};
  let total = 0;
  for (const row of rows) {
    out[row.stage] = row.n;
    total += row.n;
  }
  out[''] = total;
  return out;
}

export async function leadById(id: number): Promise<LeadDetail | null> {
  return queryOne<LeadDetail>(
    `SELECT ${LEAD_COLUMNS},
            i.description, i.lang, i.status, i.admin_note, i.service_id, i.stage_changed_at,
            i.assigned_at, i.qualified_at, i.closed_at, i.closed_reason,
            i.qualification_note, i.score_override_note, i.qualified_by,
            q.name AS qualified_by_name, i.updated_at
       ${LEAD_FROM}
       LEFT JOIN admins q ON q.id = i.qualified_by
      WHERE i.id = $1`,
    [id],
  );
}

export async function attributionFor(inquiryId: number): Promise<Attribution | null> {
  return queryOne<Attribution>(
    `SELECT utm_source, utm_medium, utm_campaign, utm_content, utm_term,
            referrer_host, landing_path, submit_path, provenance
       FROM lead_attribution WHERE inquiry_id = $1`,
    [inquiryId],
  );
}

/** Board columns, each limited, with the true total so a column can say "12 of 40". */
export async function boardColumns(
  filters: LeadFilters,
): Promise<{ stage: StageValue; total: number; rows: LeadRow[] }[]> {
  const counts = await stageCounts(filters);
  const columns = await Promise.all(
    BOARD_STAGES.map(async (stage) => {
      const { sql, values } = buildWhere({ ...filters, stage: stage.value });
      const rows = await query<LeadRow>(
        `SELECT ${LEAD_COLUMNS} ${LEAD_FROM} ${sql}
          ORDER BY array_position(ARRAY['urgent','high','normal','low']::text[], i.priority),
                   i.next_follow_up_at ASC NULLS LAST, i.created_at DESC
          LIMIT ${BOARD_COLUMN_LIMIT}`,
        values,
      );
      return { stage: stage.value as StageValue, total: counts[stage.value] ?? 0, rows };
    }),
  );
  return columns;
}

export type AdminOption = { id: number; name: string; email: string; open_leads: number };

export async function assignableAdmins(): Promise<AdminOption[]> {
  return query<AdminOption>(
    `SELECT a.id, a.name, a.email,
            (SELECT COUNT(*)::int FROM inquiries i
              WHERE i.assigned_to = a.id
                AND i.stage NOT IN ('converted','lost','disqualified','closed_unspecified')) AS open_leads
       FROM admins a ORDER BY a.name`,
  );
}

/** Distinct campaigns that actually produced a lead, for the campaign filter. */
export async function knownCampaigns(): Promise<{ campaign: string; leads: number }[]> {
  return query<{ campaign: string; leads: number }>(
    `SELECT utm_campaign AS campaign, COUNT(*)::int AS leads
       FROM lead_attribution
      WHERE utm_campaign <> ''
      GROUP BY utm_campaign ORDER BY leads DESC, campaign ASC LIMIT 50`,
  );
}

/**
 * Recomputes the denormalised `next_follow_up_at` from the lead's pending tasks.
 *
 * The column is a cache of `MIN(due_at) WHERE status = 'pending'`, kept because the list
 * sorts and filters on it and a correlated subquery per row would be the slowest part of
 * the page. It is refreshed by every task write, in the same transaction, so it cannot
 * drift — and because it is derived, rebuilding it is always safe.
 */
export const REFRESH_NEXT_FOLLOW_UP = `
  UPDATE inquiries
     SET next_follow_up_at = (
           SELECT MIN(t.due_at) FROM lead_tasks t
            WHERE t.inquiry_id = $1 AND t.status = 'pending'
         )
   WHERE id = $1`;

export function isIntentValue(value: unknown): value is IntentValue {
  return isIntent(value);
}

export function isInterestType(value: unknown): value is InterestKind {
  return isInterestKind(value);
}

export type { Priority };
