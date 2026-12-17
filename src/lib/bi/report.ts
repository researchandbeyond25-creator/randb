import { query, queryOne } from '../db';
import { BUSINESS_TZ } from '../crm/leads';
import { rate } from '../crm/metrics';
import { stageLabel } from '../crm/lifecycle';
import { INTEREST_KINDS } from '../crm/intents';
import { rangeClause, previousRange, type DateRange } from './range';

/**
 * GP-07.1 — the reporting query layer.
 *
 * This module is the only place a report figure is computed, and it computes each one
 * once. The dashboard, every report screen and every drill-down read from here, so two
 * screens cannot disagree about what "qualified" means.
 *
 * Four rules, stated here because every function below obeys them:
 *
 *   1. **One date basis per figure, written down.** Everything scoped to a range uses
 *      `inquiries.created_at` — when the inquiry arrived — unless the metric's own
 *      definition says otherwise, and the ones that differ say so in `REPORT_METRICS`.
 *      Mixing date bases between a numerator and its denominator is how a rate ends up
 *      above 100%.
 *   2. **A cohort rate, a period count and a current snapshot are three different
 *      things.** They are returned in separate fields with separate names and are never
 *      added together. A cohort rate for a recent range is still moving, and the screens
 *      say so.
 *   3. **An empty denominator is null, not zero.** `rate()` from GP-05 returns null, and
 *      the interface renders "no leads in this range" rather than "0%".
 *   4. **Nothing is invented.** There is no revenue, spend, ROAS, CAC, lifetime value,
 *      impression or click figure anywhere in this module, because no such record exists
 *      in this database. Where a reader would expect one, the screen says it is not
 *      recorded rather than showing a plausible number.
 */

export const REPORT_METRICS = {
  leads_received:
    'Inquiries whose arrival date falls inside the range, counted in Asia/Dhaka calendar days.',
  leads_qualified:
    'Of the inquiries received in the range, those that have reached Qualified at any time since. A cohort figure: the denominator is the range, the outcome is current.',
  leads_converted:
    'Of the inquiries received in the range, those now marked Converted. Also a cohort figure, and still moving for a recent range.',
  leads_lost: 'Of the inquiries received in the range, those now marked Lost.',
  leads_disqualified: 'Of the inquiries received in the range, those now marked Disqualified — not a real opportunity.',
  leads_contacted: 'Of the inquiries received in the range, those with a first contact recorded.',
  active_now:
    'Inquiries sitting in Qualified, Proposal or Negotiation at this moment. A snapshot: it ignores the range entirely.',
  unassigned_now: 'Inquiries with no administrator assigned at this moment. A snapshot.',
  follow_ups_due: 'Pending follow-ups due today or earlier, in Asia/Dhaka. A snapshot.',
  follow_ups_overdue: 'Pending follow-ups whose time has passed. A snapshot, and a subset of due.',
  follow_ups_completed: 'Follow-ups completed within the range, by completion date.',
  response_rate:
    'Of the inquiries received in the range, the share with a first contact recorded. Denominator: leads received in the range.',
  qualification_rate:
    'Of the inquiries received in the range, the share that reached Qualified. Denominator: leads received in the range.',
  conversion_rate:
    'Of the inquiries received in the range, the share now Converted. Denominator: leads received in the range.',
  assessment_coverage:
    'Of the inquiries received in the range, the share with a qualification score recorded. Measures how much of the pipeline has been assessed, not how good it is.',
  tracked_sessions:
    'Sessions recorded in the range. Covers only visitors who permitted analytics, so it is never a traffic total.',
  attributed_leads:
    'Inquiries received in the range that are linked to a tracked visitor. The rest arrived without a tracked session, which is normal and not a fault.',
  communications_sent:
    'Email messages this system handed to an SMTP server within the range and that the server accepted. Acceptance is not inbox delivery.',
  communications_failed: 'Email attempts in the range that failed at the transport.',
  communications_logged: 'Calls, meetings and messages recorded manually in the range. Nothing was sent by this system.',
} as const;

export type ReportMetricKey = keyof typeof REPORT_METRICS;

/** A figure with its previous-period counterpart, so a screen never has to compute one. */
export type Comparison = {
  value: number;
  previous: number;
  /** Percentage change, or null when the previous value was zero. */
  change: number | null;
};

function compare(value: number, previous: number): Comparison {
  return {
    value,
    previous,
    // A change from zero has no percentage. "+100%" from nothing is not information.
    change: previous === 0 ? null : Math.round(((value - previous) / previous) * 1000) / 10,
  };
}

export type LeadSummary = {
  received: number;
  qualified: number;
  converted: number;
  lost: number;
  disqualified: number;
  contacted: number;
  assessed: number;
};

/**
 * The alias `i` is not decoration: `clause` carries the record-level scope fragment, which
 * is written against `i`. Without the alias the query is valid for an owner (whose scope
 * is `TRUE`) and a syntax error for everybody else — which is exactly the defect the GP-07
 * acceptance probe found, because every earlier check had run as the owner.
 */
const LEAD_SUMMARY_SQL = (clause: string) => `
  SELECT COUNT(*)::int                                                      AS received,
         COUNT(*) FILTER (WHERE qualified_at IS NOT NULL)::int              AS qualified,
         COUNT(*) FILTER (WHERE stage = 'converted')::int                   AS converted,
         COUNT(*) FILTER (WHERE stage = 'lost')::int                        AS lost,
         COUNT(*) FILTER (WHERE stage = 'disqualified')::int                AS disqualified,
         COUNT(*) FILTER (WHERE first_contacted_at IS NOT NULL)::int        AS contacted,
         COUNT(*) FILTER (WHERE score IS NOT NULL)::int                     AS assessed
    FROM inquiries i
   WHERE ${clause}
`;

const EMPTY_SUMMARY: LeadSummary = {
  received: 0,
  qualified: 0,
  converted: 0,
  lost: 0,
  disqualified: 0,
  contacted: 0,
  assessed: 0,
};

async function leadSummary(range: DateRange, scope: { sql: string; values: unknown[] }): Promise<LeadSummary> {
  const period = rangeClause(range, 'created_at', scope.values.length + 1);
  const row = await queryOne<LeadSummary>(
    LEAD_SUMMARY_SQL(`${scope.sql} AND ${period.sql}`),
    [...scope.values, ...period.values],
  );
  return row ?? EMPTY_SUMMARY;
}

export type SnapshotCounts = {
  total: number;
  active: number;
  unassigned: number;
  unassessed: number;
  follow_ups_due: number;
  follow_ups_overdue: number;
};

/**
 * Present-tense figures. Deliberately range-independent, and labelled as such on screen:
 * "9 leads are in negotiation right now" is not a statement about the selected dates.
 */
async function snapshotCounts(scope: { sql: string; values: unknown[] }): Promise<SnapshotCounts> {
  const row = await queryOne<SnapshotCounts>(
    `SELECT
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql})                                        AS total,
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql} AND i.stage IN ('qualified','proposal','negotiation')) AS active,
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql} AND i.assigned_to IS NULL)              AS unassigned,
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql} AND i.score IS NULL)                    AS unassessed,
       (SELECT COUNT(*)::int FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
         WHERE ${scope.sql} AND t.status = 'pending'
           AND (t.due_at AT TIME ZONE '${BUSINESS_TZ}')::date <= (now() AT TIME ZONE '${BUSINESS_TZ}')::date) AS follow_ups_due,
       (SELECT COUNT(*)::int FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
         WHERE ${scope.sql} AND t.status = 'pending' AND t.due_at < now())                               AS follow_ups_overdue`,
    scope.values,
  );
  return row ?? { total: 0, active: 0, unassigned: 0, unassessed: 0, follow_ups_due: 0, follow_ups_overdue: 0 };
}

export type ManagementOverview = {
  range: DateRange;
  previous: DateRange;
  leads: LeadSummary;
  previousLeads: LeadSummary;
  snapshot: SnapshotCounts;
  received: Comparison;
  qualified: Comparison;
  converted: Comparison;
  contacted: Comparison;
  rates: {
    response: number | null;
    qualification: number | null;
    conversion: number | null;
    assessment: number | null;
  };
  previousRates: {
    response: number | null;
    qualification: number | null;
    conversion: number | null;
  };
  followUpsCompleted: Comparison;
  sessions: Comparison;
  attributedLeads: number;
  communications: { accepted: number; failed: number; logged: number };
  content: { services: number; products: number; projects: number; caseStudies: number; media: number };
};

/**
 * The management overview, in one pass.
 *
 * `scope` is the record-level restriction from `leadScopeClause()`. It is applied inside
 * every query rather than to the results, so an operator whose reach is their own leads
 * sees a report built from their own leads — not a company-wide figure with their name on
 * it, and not a company-wide figure they were never allowed to read.
 */
export async function managementOverview(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
): Promise<ManagementOverview> {
  const prev = previousRange(range);

  const [leads, previousLeads, snapshot] = await Promise.all([
    leadSummary(range, scope),
    leadSummary(prev, scope),
    snapshotCounts(scope),
  ]);

  const period = rangeClause(range, 't.completed_at', scope.values.length + 1);
  const prevPeriod = rangeClause(prev, 't.completed_at', scope.values.length + 1);
  const [completedNow, completedPrev] = await Promise.all([
    queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
        WHERE ${scope.sql} AND t.status = 'completed' AND ${period.sql}`,
      [...scope.values, ...period.values],
    ),
    queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
        WHERE ${scope.sql} AND t.status = 'completed' AND ${prevPeriod.sql}`,
      [...scope.values, ...prevPeriod.values],
    ),
  ]);

  const sessionsNow = rangeClause(range, 'started_at', 1);
  const sessionsPrev = rangeClause(prev, 'started_at', 1);
  const [sNow, sPrev] = await Promise.all([
    queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM visitor_sessions WHERE ${sessionsNow.sql}`,
      sessionsNow.values,
    ),
    queryOne<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM visitor_sessions WHERE ${sessionsPrev.sql}`,
      sessionsPrev.values,
    ),
  ]);

  const attributed = rangeClause(range, 'i.created_at', scope.values.length + 1);
  const attributedRow = await queryOne<{ n: number }>(
    `SELECT COUNT(DISTINCT i.id)::int AS n
       FROM inquiries i
       JOIN lead_visitors lv ON lv.inquiry_id = i.id
      WHERE ${scope.sql} AND ${attributed.sql}`,
    [...scope.values, ...attributed.values],
  );

  const comms = rangeClause(range, 'occurred_at', 1);
  const commsRow = await queryOne<{ accepted: number; failed: number; logged: number }>(
    `SELECT COUNT(*) FILTER (WHERE kind = 'email' AND delivery_status = 'accepted')::int AS accepted,
            COUNT(*) FILTER (WHERE kind = 'email' AND delivery_status = 'failed')::int   AS failed,
            COUNT(*) FILTER (WHERE kind = 'manual_log')::int                             AS logged
       FROM lead_communications
      WHERE ${comms.sql}`,
    comms.values,
  );

  // Published content is counted with the *same* predicate the public site resolves with,
  // taken from the GP-05 interest registry rather than restated here. The tables do not
  // share one visibility rule — a service is governed by `is_active`, while the snapshot
  // lifecycle governs the other three — and a report that invented a uniform rule would
  // disagree with the site it is reporting on.
  const content = await queryOne<{
    services: number;
    products: number;
    projects: number;
    case_studies: number;
    media: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM ${INTEREST_KINDS.service.table} WHERE ${INTEREST_KINDS.service.publishedSql})         AS services,
       (SELECT COUNT(*)::int FROM ${INTEREST_KINDS.product.table} WHERE ${INTEREST_KINDS.product.publishedSql})         AS products,
       (SELECT COUNT(*)::int FROM ${INTEREST_KINDS.project.table} WHERE ${INTEREST_KINDS.project.publishedSql})         AS projects,
       (SELECT COUNT(*)::int FROM ${INTEREST_KINDS.case_study.table} WHERE ${INTEREST_KINDS.case_study.publishedSql})   AS case_studies,
       (SELECT COUNT(*)::int FROM media_assets)                                                                         AS media`,
  );

  return {
    range,
    previous: prev,
    leads,
    previousLeads,
    snapshot,
    received: compare(leads.received, previousLeads.received),
    qualified: compare(leads.qualified, previousLeads.qualified),
    converted: compare(leads.converted, previousLeads.converted),
    contacted: compare(leads.contacted, previousLeads.contacted),
    rates: {
      response: rate(leads.contacted, leads.received),
      qualification: rate(leads.qualified, leads.received),
      conversion: rate(leads.converted, leads.received),
      assessment: rate(leads.assessed, leads.received),
    },
    previousRates: {
      response: rate(previousLeads.contacted, previousLeads.received),
      qualification: rate(previousLeads.qualified, previousLeads.received),
      conversion: rate(previousLeads.converted, previousLeads.received),
    },
    followUpsCompleted: compare(completedNow?.n ?? 0, completedPrev?.n ?? 0),
    sessions: compare(sNow?.n ?? 0, sPrev?.n ?? 0),
    attributedLeads: attributedRow?.n ?? 0,
    communications: commsRow ?? { accepted: 0, failed: 0, logged: 0 },
    content: {
      services: content?.services ?? 0,
      products: content?.products ?? 0,
      projects: content?.projects ?? 0,
      caseStudies: content?.case_studies ?? 0,
      media: content?.media ?? 0,
    },
  };
}

export type StageRow = { stage: string; label: string; n: number; share: number | null };

/** Current stage distribution for the leads received in the range. */
export async function stageBreakdown(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
): Promise<StageRow[]> {
  const period = rangeClause(range, 'created_at', scope.values.length + 1);
  const rows = await query<{ stage: string; n: number }>(
    `SELECT stage, COUNT(*)::int AS n
       FROM inquiries i
      WHERE ${scope.sql} AND ${period.sql}
      GROUP BY stage
      ORDER BY n DESC, stage`,
    [...scope.values, ...period.values],
  );
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  return rows.map((r) => ({ stage: r.stage, label: stageLabel(r.stage), n: r.n, share: rate(r.n, total) }));
}

export type OwnerRow = {
  id: number | null;
  name: string;
  received: number;
  converted: number;
  open_now: number;
  overdue_now: number;
  conversion_rate: number | null;
};

/**
 * Lead ownership and workload.
 *
 * `received` and `converted` are cohort figures over the range; `open_now` and
 * `overdue_now` are snapshots. They sit in one table because that is how the work is
 * read, and each column says which kind it is in its header.
 *
 * This is a workload report, not a performance score. Conversion depends on what arrived,
 * not only on who worked it, and the screen says so rather than ranking people.
 */
export async function ownerPerformance(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
): Promise<OwnerRow[]> {
  const period = rangeClause(range, 'i.created_at', scope.values.length + 1);
  const rows = await query<{
    id: number | null;
    name: string | null;
    received: number;
    converted: number;
    open_now: number;
    overdue_now: number;
  }>(
    `SELECT a.id,
            a.name,
            COUNT(*) FILTER (WHERE ${period.sql})::int                                     AS received,
            COUNT(*) FILTER (WHERE ${period.sql} AND i.stage = 'converted')::int           AS converted,
            COUNT(*) FILTER (WHERE i.stage IN ('new','contacted','qualifying','qualified','proposal','negotiation'))::int AS open_now,
            (SELECT COUNT(*)::int FROM lead_tasks t
              WHERE t.status = 'pending' AND t.due_at < now()
                AND t.inquiry_id IN (SELECT id FROM inquiries x WHERE x.assigned_to IS NOT DISTINCT FROM a.id)) AS overdue_now
       FROM inquiries i
       LEFT JOIN admins a ON a.id = i.assigned_to
      WHERE ${scope.sql}
      GROUP BY a.id, a.name
      ORDER BY received DESC, open_now DESC`,
    [...scope.values, ...period.values],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? 'Unassigned',
    received: r.received,
    converted: r.converted,
    open_now: r.open_now,
    overdue_now: r.overdue_now,
    conversion_rate: rate(r.converted, r.received),
  }));
}

export type DemandRow = { label: string; kind: string; received: number; converted: number; rate: number | null };

/**
 * What people are asking about: service, product, project and general demand.
 *
 * Reads the GP-05 intent columns on the inquiry, which record what the visitor was looking
 * at when they enquired. An inquiry with no recorded intent is reported as "Not recorded"
 * rather than being distributed across the others.
 */
export async function demandBreakdown(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
): Promise<DemandRow[]> {
  const period = rangeClause(range, 'i.created_at', scope.values.length + 1);
  const rows = await query<{ label: string | null; kind: string | null; received: number; converted: number }>(
    `SELECT COALESCE(NULLIF(i.interest_title, ''), s.title, 'Not recorded') AS label,
            COALESCE(NULLIF(i.interest_type, ''), 'unspecified')            AS kind,
            COUNT(*)::int                                                 AS received,
            COUNT(*) FILTER (WHERE i.stage = 'converted')::int            AS converted
       FROM inquiries i
       LEFT JOIN services s ON s.id = i.service_id
      WHERE ${scope.sql} AND ${period.sql}
      GROUP BY 1, 2
      ORDER BY received DESC, label
      LIMIT 50`,
    [...scope.values, ...period.values],
  );
  return rows.map((r) => ({
    label: r.label ?? 'Not recorded',
    kind: r.kind ?? 'unspecified',
    received: r.received,
    converted: r.converted,
    rate: rate(r.converted, r.received),
  }));
}

export type AcquisitionReportRow = {
  source: string;
  medium: string;
  campaign: string;
  sessions: number;
  leads: number;
  converted: number;
  lead_rate: number | null;
};

/**
 * Acquisition to lead, for the range.
 *
 * Sessions come from consented visitors only; leads exist regardless of consent. The two
 * columns therefore have different coverage, which the screen states plainly — a
 * "conversion rate" computed across them would divide a complete number by a partial one.
 * It is still worth showing, because the comparison between campaigns is meaningful even
 * when the absolute rate is not.
 */
export async function acquisitionReport(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
  limit = 50,
): Promise<AcquisitionReportRow[]> {
  // Parameter order matters here, because three fragments contribute placeholders to one
  // statement: the scope fragment was numbered from $1 by its caller, so the two range
  // fragments must continue from where it stopped rather than restarting at $1.
  const sessions = rangeClause(range, 's.started_at', scope.values.length + 1);
  const leads = rangeClause(range, 'i.created_at', scope.values.length + sessions.values.length + 1);
  return query<AcquisitionReportRow>(
    `WITH session_counts AS (
       SELECT COALESCE(NULLIF(s.utm_source, ''), 'direct')   AS source,
              COALESCE(NULLIF(s.utm_medium, ''), 'none')     AS medium,
              COALESCE(NULLIF(s.utm_campaign, ''), 'none')   AS campaign,
              COUNT(*)::int                                   AS sessions
         FROM visitor_sessions s
        WHERE ${sessions.sql}
        GROUP BY 1, 2, 3
     ),
     lead_counts AS (
       SELECT COALESCE(NULLIF(la.utm_source, ''), 'direct')  AS source,
              COALESCE(NULLIF(la.utm_medium, ''), 'none')    AS medium,
              COALESCE(NULLIF(la.utm_campaign, ''), 'none')  AS campaign,
              COUNT(*)::int                                   AS leads,
              COUNT(*) FILTER (WHERE i.stage = 'converted')::int AS converted
         FROM inquiries i
         LEFT JOIN lead_attribution la ON la.inquiry_id = i.id
        WHERE ${scope.sql} AND ${leads.sql}
        GROUP BY 1, 2, 3
     )
     SELECT COALESCE(sc.source, lc.source)     AS source,
            COALESCE(sc.medium, lc.medium)     AS medium,
            COALESCE(sc.campaign, lc.campaign) AS campaign,
            COALESCE(sc.sessions, 0)           AS sessions,
            COALESCE(lc.leads, 0)              AS leads,
            COALESCE(lc.converted, 0)          AS converted,
            CASE WHEN COALESCE(sc.sessions, 0) > 0
                 THEN ROUND((COALESCE(lc.leads, 0)::numeric / sc.sessions) * 1000) / 10
                 ELSE NULL END                 AS lead_rate
       FROM session_counts sc
       FULL OUTER JOIN lead_counts lc
         ON lc.source = sc.source AND lc.medium = sc.medium AND lc.campaign = sc.campaign
      ORDER BY leads DESC, sessions DESC
      LIMIT ${Math.min(Math.max(limit, 1), 200)}`,
    [...scope.values, ...sessions.values, ...leads.values],
  );
}

export type TrendPoint = { bucket: string; received: number; converted: number };

/**
 * Daily or monthly buckets across the range, in business time.
 *
 * The bucket size follows the span rather than being configurable: a 400-day report drawn
 * in daily buckets is unreadable, and a 7-day report drawn in months is one bar.
 */
export async function trendSeries(
  range: DateRange,
  scope: { sql: string; values: unknown[] },
): Promise<{ points: TrendPoint[]; bucket: 'day' | 'month' }> {
  const bucket: 'day' | 'month' = range.days > 92 ? 'month' : 'day';
  const period = rangeClause(range, 'created_at', scope.values.length + 1);
  const points = await query<TrendPoint>(
    `SELECT to_char(date_trunc('${bucket}', created_at AT TIME ZONE '${BUSINESS_TZ}'), ${
      bucket === 'day' ? `'YYYY-MM-DD'` : `'YYYY-MM'`
    }) AS bucket,
            COUNT(*)::int                                     AS received,
            COUNT(*) FILTER (WHERE stage = 'converted')::int   AS converted
       FROM inquiries i
      WHERE ${scope.sql} AND ${period.sql}
      GROUP BY 1
      ORDER BY 1`,
    [...scope.values, ...period.values],
  );
  return { points, bucket };
}

export type OperationsWarning = {
  key: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  href?: string;
};

/**
 * Configuration and operational warnings, computed from real state.
 *
 * Every entry is a fact about this installation, not a recommendation template: each one
 * is produced by a query or an environment check that can be pointed at. Nothing here
 * claims a production status, because none of it has been verified in production.
 */
export async function operationsWarnings(): Promise<OperationsWarning[]> {
  const warnings: OperationsWarning[] = [];

  const row = await queryOne<{
    unassigned: number;
    overdue: number;
    unassessed: number;
    failed_comms: number;
    failed_notifications: number;
    missing_seo: number;
    disabled_admins: number;
    roleless_admins: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM inquiries WHERE assigned_to IS NULL AND stage NOT IN ('converted','lost','disqualified','closed_unspecified')) AS unassigned,
       (SELECT COUNT(*)::int FROM lead_tasks WHERE status = 'pending' AND due_at < now())            AS overdue,
       (SELECT COUNT(*)::int FROM inquiries WHERE score IS NULL AND stage NOT IN ('converted','lost','disqualified','closed_unspecified')) AS unassessed,
       (SELECT COUNT(*)::int FROM lead_communications WHERE delivery_status = 'failed' AND occurred_at > now() - interval '30 days') AS failed_comms,
       (SELECT COUNT(*)::int FROM lead_notifications WHERE status IN ('failed','not_configured') AND attempted_at > now() - interval '30 days') AS failed_notifications,
       (SELECT COUNT(*)::int FROM seo_pages WHERE is_managed AND (title_en = '' OR description_en = '')) AS missing_seo,
       (SELECT COUNT(*)::int FROM admins WHERE NOT is_active)                                        AS disabled_admins,
       (SELECT COUNT(*)::int FROM admins WHERE role_id IS NULL AND is_active)                        AS roleless_admins`,
  );

  if (!row) return warnings;

  if (row.unassigned > 0) {
    warnings.push({
      key: 'unassigned_leads',
      severity: row.unassigned > 5 ? 'warning' : 'info',
      title: `${row.unassigned} open lead${row.unassigned === 1 ? '' : 's'} with no owner`,
      detail: 'An unassigned lead has nobody accountable for the next step.',
      href: '/admin/leads?assigned=unassigned',
    });
  }
  if (row.overdue > 0) {
    warnings.push({
      key: 'overdue_follow_ups',
      severity: 'warning',
      title: `${row.overdue} overdue follow-up${row.overdue === 1 ? '' : 's'}`,
      detail: 'Pending follow-ups whose time has passed, in Asia/Dhaka.',
      href: '/admin/leads/follow-ups',
    });
  }
  if (row.unassessed > 0) {
    warnings.push({
      key: 'unassessed_leads',
      severity: 'info',
      title: `${row.unassessed} open lead${row.unassessed === 1 ? '' : 's'} not yet assessed`,
      detail: 'Qualification has not been recorded, so the score-based reports do not cover them.',
      href: '/admin/leads/qualification',
    });
  }
  if (row.failed_comms > 0 || row.failed_notifications > 0) {
    warnings.push({
      key: 'communication_failures',
      severity: 'warning',
      title: `${row.failed_comms + row.failed_notifications} communication failure${row.failed_comms + row.failed_notifications === 1 ? '' : 's'} in 30 days`,
      detail: 'An email attempt was refused by the transport, or SMTP was not configured when one was due.',
      href: '/admin/communication/diagnostics',
    });
  }
  if (row.missing_seo > 0) {
    warnings.push({
      key: 'missing_seo',
      severity: 'info',
      title: `${row.missing_seo} managed page${row.missing_seo === 1 ? '' : 's'} without its own title or description`,
      detail: 'These pages fall back to their on-page heading, which is valid but not deliberate.',
      href: '/admin/seo/diagnostics',
    });
  }
  if (row.roleless_admins > 0) {
    warnings.push({
      key: 'roleless_admins',
      severity: 'critical',
      title: `${row.roleless_admins} active administrator${row.roleless_admins === 1 ? '' : 's'} with no role`,
      detail: 'An administrator with no role can sign in and do nothing. Assign a role or disable the account.',
      href: '/admin/access/users',
    });
  }

  return warnings;
}
