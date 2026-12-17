import { query, queryOne } from '../db';
import { BUSINESS_TZ } from './leads';

/**
 * GP-08.1 — the scope a counted figure is counted inside.
 *
 * Built by `aggregateScopeClause` in src/lib/access/session.ts from the viewer's identity:
 * company-wide when they hold `dashboard.company_metrics`, otherwise exactly the
 * record scope that decides which leads they may open. It is a required argument on every
 * function below that counts leads, so a new screen cannot quietly default to the whole
 * business — the call site has to say which it means.
 */
export type MetricScope = {
  sql: string;
  values: unknown[];
  companyWide: boolean;
  /** Who is looking, for the few figures that are per-person rather than per-record. */
  viewerId?: number;
};

/**
 * The company-wide scope, for the screens whose own functional permission already grants
 * company-wide information.
 *
 * The marketing workspace is the case: `marketing.view` is described, granted and audited
 * as "visitors, sessions, acquisition, campaigns, funnel and attribution" across the
 * business, and campaign totals scoped to one operator's assigned leads would not be a
 * safer marketing report, it would be a misleading one. Named rather than implied, so that
 * every company-wide reading in this system is visible at its call site.
 */
export const COMPANY_WIDE_METRICS: MetricScope = { sql: 'TRUE', values: [], companyWide: true };

/**
 * GP-05 — CRM metrics.
 *
 * Every number here is counted from this website's own lead records. The rules the whole
 * module obeys:
 *
 * **One definition per metric, written down.** `METRIC_DEFINITIONS` is the text shown to
 * the owner beside each figure, and it describes the SQL below it. A metric whose
 * definition is only in a developer's head is a metric two screens will eventually
 * disagree about.
 *
 * **A cohort rate and a snapshot are different things.** "42% of the leads that arrived
 * in this period have converted" is a cohort statement about a fixed set of leads whose
 * outcome may still change. "9 leads are in negotiation right now" is a snapshot of the
 * present. They are computed separately, labelled separately, and never added together.
 *
 * **Zero denominators give null, not 0% and never a crash.** A period with no leads has
 * no conversion rate; that is reported as "no leads in this period", which is a different
 * fact from "0% converted".
 *
 * **Nothing external is invented.** There is no visitor count, no ad spend, no impression
 * count, no cost per acquisition, no return on ad spend and no revenue, because nothing in
 * this database records any of them. Those figures need the advertising integrations of
 * GP-06 and financial records this system does not hold, and a plausible-looking number
 * in their place would be worse than their absence.
 */

export const METRIC_DEFINITIONS = {
  total: 'Every lead ever received, whatever its stage.',
  new_leads: 'Leads that arrived within the selected period, by the date the inquiry was received.',
  qualified: 'Leads that have reached Qualified at some point — counted by the qualified-on date being set, so a lead that later converted still counts.',
  active: 'Leads sitting in Qualified, Proposal or Negotiation right now. A snapshot, not a period count.',
  converted: 'Leads marked Converted / won. A recorded business outcome, not a payment.',
  lost: 'Leads marked Lost — a real opportunity that did not come off.',
  disqualified: 'Leads marked Disqualified — not a real opportunity.',
  unassigned: 'Leads with no administrator assigned, whatever their stage.',
  due_today: 'Pending follow-ups due today in Asia/Dhaka.',
  overdue: 'Pending follow-ups whose time has passed.',
  qualification_rate: 'Of the leads that arrived in the period, the share that have reached Qualified. A cohort rate: the denominator is leads received in the period, not all leads.',
  conversion_rate: 'Of the leads that arrived in the period, the share now marked Converted. A cohort rate, and still moving: recent leads have had less time to convert.',
  response: 'Of the leads that arrived in the period, the share with a first contact recorded.',
} as const;

export type Period = { from: string | null; to: string | null; label: string };

export const PERIODS = [
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
  { value: '12m', label: 'Last 12 months', days: 365 },
  { value: 'all', label: 'All time', days: null },
] as const;

export type PeriodValue = (typeof PERIODS)[number]['value'];

export function isPeriod(value: unknown): value is PeriodValue {
  return typeof value === 'string' && PERIODS.some((p) => p.value === value);
}

export function periodOf(value: unknown): (typeof PERIODS)[number] {
  return PERIODS.find((p) => p.value === value) ?? PERIODS[1];
}

/**
 * The period filter and the viewer's scope, as one WHERE clause.
 *
 * All the period-scoped figures use the same fragment on the same column
 * (`inquiries.created_at`), so "new leads", the qualification rate and the conversion
 * rate are all talking about one identical set of leads. Mixing date columns between
 * numerator and denominator is the classic way a dashboard produces a rate above 100%.
 *
 * Scope parameters come first ($1 onwards) and the period's day count takes the next
 * placeholder, so the two fragments can be composed without renumbering either. Every
 * counted figure below goes through this: a figure that forgets the scope is a figure that
 * reports the whole business to somebody who may open three leads of it.
 */
function scopedClause(period: PeriodValue, scope: MetricScope, alias = 'i'): { sql: string; values: unknown[] } {
  const days = periodOf(period).days;
  if (days === null) return { sql: scope.sql, values: [...scope.values] };
  const d = `$${scope.values.length + 1}`;
  return {
    sql: `${scope.sql} AND ${alias}.created_at > now() - (${d} || ' days')::interval`,
    values: [...scope.values, String(days)],
  };
}

export type Snapshot = {
  total: number;
  new_leads: number;
  qualified: number;
  active: number;
  converted: number;
  lost: number;
  disqualified: number;
  on_hold: number;
  legacy_unspecified: number;
  unassigned: number;
  unassessed: number;
  contacted: number;
  period_leads: number;
  period_qualified: number;
  period_converted: number;
  period_contacted: number;
  prev_period_leads: number;
};

export async function snapshot(period: PeriodValue, scope: MetricScope): Promise<Snapshot> {
  const days = periodOf(period).days;
  // The scope fragment goes in the WHERE clause, not onto the rows afterwards: these are
  // COUNTs, and "afterwards" would mean they had already been counted over the whole
  // business. Its own placeholders are $1…$n, so the period's day count takes the next one.
  const d = `$${scope.values.length + 1}`;
  const inPeriod = days === null ? 'TRUE' : `created_at > now() - (${d} || ' days')::interval`;
  const inPrevPeriod =
    days === null
      ? 'FALSE'
      : `created_at <= now() - (${d} || ' days')::interval AND created_at > now() - ((${d}::int * 2) || ' days')::interval`;
  const values: unknown[] = days === null ? [...scope.values] : [...scope.values, String(days)];

  const row = await queryOne<Snapshot>(
    `SELECT
       COUNT(*)::int                                                          AS total,
       COUNT(*) FILTER (WHERE ${inPeriod})::int                               AS new_leads,
       COUNT(*) FILTER (WHERE qualified_at IS NOT NULL)::int                  AS qualified,
       COUNT(*) FILTER (WHERE stage IN ('qualified','proposal','negotiation'))::int AS active,
       COUNT(*) FILTER (WHERE stage = 'converted')::int                       AS converted,
       COUNT(*) FILTER (WHERE stage = 'lost')::int                            AS lost,
       COUNT(*) FILTER (WHERE stage = 'disqualified')::int                    AS disqualified,
       COUNT(*) FILTER (WHERE stage = 'on_hold')::int                         AS on_hold,
       COUNT(*) FILTER (WHERE stage = 'closed_unspecified')::int              AS legacy_unspecified,
       COUNT(*) FILTER (WHERE assigned_to IS NULL)::int                       AS unassigned,
       COUNT(*) FILTER (WHERE score IS NULL)::int                             AS unassessed,
       COUNT(*) FILTER (WHERE first_contacted_at IS NOT NULL)::int            AS contacted,
       COUNT(*) FILTER (WHERE ${inPeriod})::int                               AS period_leads,
       COUNT(*) FILTER (WHERE ${inPeriod} AND qualified_at IS NOT NULL)::int   AS period_qualified,
       COUNT(*) FILTER (WHERE ${inPeriod} AND stage = 'converted')::int        AS period_converted,
       COUNT(*) FILTER (WHERE ${inPeriod} AND first_contacted_at IS NOT NULL)::int AS period_contacted,
       COUNT(*) FILTER (WHERE ${inPrevPeriod})::int                           AS prev_period_leads
     FROM inquiries i
     WHERE ${scope.sql}`,
    values,
  );
  return (
    row ?? {
      total: 0, new_leads: 0, qualified: 0, active: 0, converted: 0, lost: 0, disqualified: 0,
      on_hold: 0, legacy_unspecified: 0, unassigned: 0, unassessed: 0, contacted: 0,
      period_leads: 0, period_qualified: 0, period_converted: 0, period_contacted: 0, prev_period_leads: 0,
    }
  );
}

/**
 * A percentage, or null when there is nothing to divide by.
 *
 * The null is the whole point. `0 / 0` is not 0%, and a dashboard that prints 0% for an
 * empty period tells the owner their campaign failed when in fact it has not started.
 */
export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export type Distribution = { key: string; label: string; n: number };

export async function stageDistribution(period: PeriodValue, scope: MetricScope): Promise<Distribution[]> {
  const { sql, values } = scopedClause(period, scope);
  return query<Distribution>(
    `SELECT i.stage AS key, i.stage AS label, COUNT(*)::int AS n
       FROM inquiries i WHERE ${sql} GROUP BY i.stage ORDER BY n DESC`,
    values,
  );
}

export async function sourceDistribution(period: PeriodValue, scope: MetricScope): Promise<Distribution[]> {
  const { sql, values } = scopedClause(period, scope);
  return query<Distribution>(
    `SELECT i.source AS key, i.source AS label, COUNT(*)::int AS n
       FROM inquiries i WHERE ${sql} GROUP BY i.source ORDER BY n DESC`,
    values,
  );
}

export type CampaignRow = {
  utm_campaign: string;
  utm_source: string;
  utm_medium: string;
  leads: number;
  qualified: number;
  converted: number;
  lost: number;
};

/**
 * Lead counts per campaign.
 *
 * Counts of leads, and nothing else. There is no spend column, no click count and no cost
 * per lead, because this website has no connection to any advertising account — and the
 * screen that renders this says so, rather than leaving an empty column that looks like a
 * zero.
 */
export async function campaignPerformance(period: PeriodValue, scope: MetricScope): Promise<CampaignRow[]> {
  const { sql, values } = scopedClause(period, scope);
  return query<CampaignRow>(
    `SELECT att.utm_campaign, att.utm_source, att.utm_medium,
            COUNT(*)::int                                               AS leads,
            COUNT(*) FILTER (WHERE i.qualified_at IS NOT NULL)::int     AS qualified,
            COUNT(*) FILTER (WHERE i.stage = 'converted')::int          AS converted,
            COUNT(*) FILTER (WHERE i.stage IN ('lost','disqualified'))::int AS lost
       FROM inquiries i
       JOIN lead_attribution att ON att.inquiry_id = i.id
      WHERE ${sql} AND att.provenance = 'campaign'
      GROUP BY att.utm_campaign, att.utm_source, att.utm_medium
      ORDER BY leads DESC, att.utm_campaign ASC
      LIMIT 50`,
    values,
  );
}

export type InterestRow = { label: string; kind: string; leads: number; converted: number };

/** What leads are asking about — the service, product or project named on the lead. */
export async function interestDemand(period: PeriodValue, scope: MetricScope): Promise<InterestRow[]> {
  const { sql, values } = scopedClause(period, scope);
  return query<InterestRow>(
    `SELECT COALESCE(NULLIF(i.interest_title, ''), NULLIF(i.service_title, ''), 'Not specified') AS label,
            COALESCE(i.interest_type, 'service')                                                AS kind,
            COUNT(*)::int                                                                        AS leads,
            COUNT(*) FILTER (WHERE i.stage = 'converted')::int                                   AS converted
       FROM inquiries i WHERE ${sql}
      GROUP BY 1, 2 ORDER BY leads DESC, label ASC LIMIT 10`,
    values,
  );
}

export type TrendPoint = { bucket: string; leads: number; converted: number };

/**
 * Leads per day or per month over the period.
 *
 * Bucketed in the business timezone so a lead that arrived at 1am Dhaka time counts on the
 * Dhaka day it arrived, not the UTC one. Buckets with no leads are produced by
 * `generate_series` rather than skipped, so a quiet week shows as a gap at zero instead of
 * silently compressing the axis.
 */
export async function trend(period: PeriodValue, scope: MetricScope): Promise<TrendPoint[]> {
  const days = periodOf(period).days;
  const monthly = days === null || days > 120;
  const span = days ?? 365;
  const unit = monthly ? 'month' : 'day';
  const d = `$${scope.values.length + 1}`;
  return query<TrendPoint>(
    `WITH buckets AS (
        SELECT generate_series(
                 date_trunc('${unit}', (now() AT TIME ZONE '${BUSINESS_TZ}') - (${d} || ' days')::interval),
                 date_trunc('${unit}', (now() AT TIME ZONE '${BUSINESS_TZ}')),
                 '1 ${unit}'::interval
               ) AS bucket
      ),
      leads AS (
        SELECT date_trunc('${unit}', (i.created_at AT TIME ZONE '${BUSINESS_TZ}')) AS bucket,
               COUNT(*)::int                                        AS leads,
               COUNT(*) FILTER (WHERE i.stage = 'converted')::int    AS converted
          FROM inquiries i
         WHERE ${scope.sql} AND i.created_at > now() - (${d} || ' days')::interval
         GROUP BY 1
      )
      SELECT to_char(b.bucket, '${monthly ? 'YYYY-MM' : 'YYYY-MM-DD'}') AS bucket,
             COALESCE(l.leads, 0)     AS leads,
             COALESCE(l.converted, 0) AS converted
        FROM buckets b LEFT JOIN leads l ON l.bucket = b.bucket
       ORDER BY b.bucket`,
    [...scope.values, String(span)],
  );
}

export type OwnerLoad = { id: number | null; name: string; open_leads: number; overdue_tasks: number; converted: number };

export async function ownerLoad(scope: MetricScope): Promise<OwnerLoad[]> {
  // Team workload is a statement about other people's work. A viewer without company-wide
  // figures is shown their own row only — not a redacted list of colleagues, which would
  // still disclose who exists and how many leads each is carrying.
  const d = `$${scope.values.length + 1}`;
  const rows = await query<OwnerLoad>(
    `SELECT a.id, a.name,
            COUNT(i.id) FILTER (WHERE i.stage NOT IN ('converted','lost','disqualified','closed_unspecified'))::int AS open_leads,
            (SELECT COUNT(*)::int FROM lead_tasks t WHERE t.assigned_to = a.id AND t.status = 'pending' AND t.due_at < now()) AS overdue_tasks,
            COUNT(i.id) FILTER (WHERE i.stage = 'converted')::int AS converted
       FROM admins a LEFT JOIN inquiries i ON i.assigned_to = a.id AND ${scope.sql}
      WHERE ${scope.companyWide ? 'TRUE' : `a.id = ${d}`}
      GROUP BY a.id, a.name ORDER BY a.name`,
    scope.companyWide ? [...scope.values] : [...scope.values, scope.viewerId ?? -1],
  );
  return rows;
}

/** Attribution coverage — how much of the lead base has any attribution at all. */
export async function attributionCoverage(
  scope: MetricScope,
): Promise<{ total: number; captured: number; unknown: number; by_provenance: Distribution[] }> {
  const totals = await queryOne<{ total: number; captured: number; unknown: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE att.provenance IS NOT NULL AND att.provenance <> 'unknown')::int AS captured,
            COUNT(*) FILTER (WHERE att.provenance IS NULL OR att.provenance = 'unknown')::int       AS unknown
       FROM inquiries i LEFT JOIN lead_attribution att ON att.inquiry_id = i.id
      WHERE ${scope.sql}`,
    [...scope.values],
  );
  const by = await query<Distribution>(
    `SELECT COALESCE(att.provenance, 'unknown') AS key, COALESCE(att.provenance, 'unknown') AS label, COUNT(*)::int AS n
       FROM inquiries i LEFT JOIN lead_attribution att ON att.inquiry_id = i.id
      WHERE ${scope.sql}
      GROUP BY 1, 2 ORDER BY n DESC`,
    [...scope.values],
  );
  return { total: totals?.total ?? 0, captured: totals?.captured ?? 0, unknown: totals?.unknown ?? 0, by_provenance: by };
}

/** Notification delivery, as recorded at the time of sending. */
export async function notificationHealth(): Promise<{ type: string; status: string; n: number }[]> {
  return query<{ type: string; status: string; n: number }>(
    `SELECT type, status, COUNT(*)::int AS n FROM lead_notifications GROUP BY type, status ORDER BY type, status`,
  );
}
