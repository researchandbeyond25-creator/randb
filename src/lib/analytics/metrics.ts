import { query, queryOne } from '@/lib/db';
import { periodOf, type PeriodValue } from '@/lib/crm/metrics';

/**
 * GP-06.4 — the figures the marketing dashboard reports.
 *
 * Every function here is a count of something this database actually holds, and the three
 * rules the whole file is built on are about what that means:
 *
 * 1. **The population is tracked, consented visitors — never "all visitors".** A visitor
 *    who refused analytics has no row anywhere in these tables, by design. So "tracked
 *    sessions" is a count of sessions that were permitted to be counted, and the dashboard
 *    labels it that way everywhere it appears. There is no total-visitors figure, there is
 *    no estimate of one, and the share of visitors who refused is not reported because
 *    measuring it would mean tracking them.
 * 2. **Leads come from `inquiries`, not from events.** A lead is a lead whether or not the
 *    visitor accepted cookies, so the lead counts are read from the CRM and the event
 *    tables supply only the session-level stages. That split is what keeps "leads" honest
 *    and the funnel's stages comparable.
 * 3. **Nothing is invented.** There is no impressions, clicks, spend, cost-per-lead,
 *    cost-per-acquisition, return-on-ad-spend, revenue or profit figure in this file,
 *    because none of those exists anywhere in this system. The pages report them as not
 *    connected.
 *
 * Dates are bounded by the selected period and handled in Asia/Dhaka, the same business
 * timezone GP-05 pinned, so a day on this dashboard is the same day as on the CRM's.
 */

export const MARKETING_METRICS = {
  tracked_visitors:
    'Distinct visitor identifiers with activity in the period. Only visitors who permitted analytics have an identifier, so this is not a count of everyone who visited.',
  tracked_sessions:
    'Sessions started in the period by a consented visitor. A session ends after the configured inactivity timeout (30 minutes by default).',
  page_views: 'page_view events in the period. One per route opened, including client-side navigation.',
  cta_clicks: 'cta_click events in the period. A click on an approved call to action, not a form submission.',
  form_starts: 'form_start events — the first time the inquiry form was focused in a session.',
  submit_attempts:
    'form_submit_attempt events. An attempt, which may have failed validation. It is not a lead.',
  leads: 'Inquiries received in the period, read from the CRM. Includes leads from visitors who refused analytics.',
  tracked_leads: 'Leads in the period that have a visitor association — that is, submitted by a consented session.',
  untracked_leads:
    'Leads in the period with no visitor association. Not "from nowhere": the visitor had not permitted analytics, or arrived before tracking existed.',
  qualified: 'Leads received in the period that have reached Qualified, by the qualified-on date.',
  converted: 'Leads received in the period now marked Converted. A recorded business outcome, not a payment.',
  session_to_lead:
    'Tracked leads divided by tracked sessions, both within the period. Only comparable within the consented population.',
  visitor_to_lead: 'Tracked leads divided by tracked visitors, both within the period.',
} as const;

function days(period: PeriodValue): number | null {
  return periodOf(period).days;
}

/** The period filter for an event-table column, matching the CRM's shape. */
function since(period: PeriodValue, column: string): { sql: string; values: unknown[] } {
  const d = days(period);
  if (d === null) return { sql: 'TRUE', values: [] };
  return { sql: `${column} > now() - ($1 || ' days')::interval`, values: [String(d)] };
}

export type MarketingOverview = {
  trackedVisitors: number;
  trackedSessions: number;
  pageViews: number;
  ctaClicks: number;
  formStarts: number;
  submitAttempts: number;
  leads: number;
  trackedLeads: number;
  untrackedLeads: number;
  qualified: number;
  converted: number;
};

export async function marketingOverview(period: PeriodValue): Promise<MarketingOverview> {
  const events = since(period, 'e.occurred_at');
  const sessions = since(period, 's.started_at');
  const leads = since(period, 'i.created_at');

  const [eventRow, sessionRow, leadRow] = await Promise.all([
    queryOne<Record<string, number>>(
      `SELECT count(DISTINCT e.visitor_id)::int                                    AS tracked_visitors,
              count(*) FILTER (WHERE e.name = 'page_view')::int                    AS page_views,
              count(*) FILTER (WHERE e.name = 'cta_click')::int                    AS cta_clicks,
              count(*) FILTER (WHERE e.name = 'form_start')::int                   AS form_starts,
              count(*) FILTER (WHERE e.name = 'form_submit_attempt')::int          AS submit_attempts
         FROM analytics_events e WHERE ${events.sql}`,
      events.values,
    ),
    queryOne<Record<string, number>>(
      `SELECT count(*)::int AS tracked_sessions FROM visitor_sessions s WHERE ${sessions.sql}`,
      sessions.values,
    ),
    queryOne<Record<string, number>>(
      `SELECT count(*)::int                                                        AS leads,
              count(*) FILTER (WHERE lv.inquiry_id IS NOT NULL)::int               AS tracked_leads,
              count(*) FILTER (WHERE lv.inquiry_id IS NULL)::int                   AS untracked_leads,
              count(*) FILTER (WHERE i.qualified_at IS NOT NULL)::int              AS qualified,
              count(*) FILTER (WHERE i.stage = 'converted')::int                   AS converted
         FROM inquiries i LEFT JOIN lead_visitors lv ON lv.inquiry_id = i.id
        WHERE ${leads.sql}`,
      leads.values,
    ),
  ]);

  return {
    trackedVisitors: eventRow?.tracked_visitors ?? 0,
    trackedSessions: sessionRow?.tracked_sessions ?? 0,
    pageViews: eventRow?.page_views ?? 0,
    ctaClicks: eventRow?.cta_clicks ?? 0,
    formStarts: eventRow?.form_starts ?? 0,
    submitAttempts: eventRow?.submit_attempts ?? 0,
    leads: leadRow?.leads ?? 0,
    trackedLeads: leadRow?.tracked_leads ?? 0,
    untrackedLeads: leadRow?.untracked_leads ?? 0,
    qualified: leadRow?.qualified ?? 0,
    converted: leadRow?.converted ?? 0,
  };
}

export type AcquisitionRow = {
  source: string;
  medium: string;
  campaign: string;
  referrer_host: string;
  provenance: string;
  sessions: number;
  leads: number;
  converted: number;
};

/**
 * Sessions and the leads that came out of them, grouped by acquisition.
 *
 * The attribution model is **session-touch**: a lead is counted against the campaign of the
 * session that submitted it. It is one model, stated on the page, and the page does not add
 * it to first-touch figures — summing two models into one total is how a dashboard reports
 * more conversions than it had.
 *
 * `provenance` travels with every row for the same reason it does in GP-05: 'unknown' means
 * nothing was observed, and it is never shown as direct traffic.
 */
export async function acquisition(period: PeriodValue, limit = 50): Promise<AcquisitionRow[]> {
  const sessions = since(period, 's.started_at');
  return query<AcquisitionRow>(
    `SELECT COALESCE(NULLIF(s.utm_source, ''), '(not set)')   AS source,
            COALESCE(NULLIF(s.utm_medium, ''), '(not set)')   AS medium,
            COALESCE(NULLIF(s.utm_campaign, ''), '(not set)') AS campaign,
            COALESCE(NULLIF(s.referrer_host, ''), '')         AS referrer_host,
            s.provenance                                      AS provenance,
            count(DISTINCT s.session_id)::int                 AS sessions,
            count(DISTINCT lv.inquiry_id)::int                AS leads,
            count(DISTINCT lv.inquiry_id) FILTER (WHERE i.stage = 'converted')::int AS converted
       FROM visitor_sessions s
       LEFT JOIN lead_visitors lv ON lv.session_id = s.session_id
       LEFT JOIN inquiries i ON i.id = lv.inquiry_id
      WHERE ${sessions.sql}
      GROUP BY 1, 2, 3, 4, 5
      ORDER BY sessions DESC, leads DESC
      LIMIT ${Number(limit)}`,
    sessions.values,
  );
}

export type LandingRow = { landing_path: string; sessions: number; leads: number; page_views: number };

export async function landingPerformance(period: PeriodValue, limit = 30): Promise<LandingRow[]> {
  const sessions = since(period, 's.started_at');
  return query<LandingRow>(
    `SELECT COALESCE(NULLIF(s.landing_path, ''), '(not recorded)') AS landing_path,
            count(DISTINCT s.session_id)::int                      AS sessions,
            count(DISTINCT lv.inquiry_id)::int                     AS leads,
            COALESCE(SUM(s.page_view_count), 0)::int               AS page_views
       FROM visitor_sessions s
       LEFT JOIN lead_visitors lv ON lv.session_id = s.session_id
      WHERE ${sessions.sql}
      GROUP BY 1
      ORDER BY sessions DESC
      LIMIT ${Number(limit)}`,
    sessions.values,
  );
}

/**
 * The six funnel stages, each with its reporting unit named.
 *
 * The units differ on purpose and are labelled rather than blended: the first four are
 * counts of **sessions** in which something happened, the last two are counts of **leads**.
 * A funnel that mixed raw event counts with unique sessions would show more form starts
 * than sessions and look like a bug in the website rather than a bug in the chart.
 *
 * These are **independent stage totals**, not an ordered progression: a session that
 * submitted without ever clicking a call to action appears in the submit stage and not in
 * the CTA stage, so a later number can exceed an earlier one. The page says so.
 */
export type FunnelStage = { key: string; label: string; unit: 'sessions' | 'leads'; n: number; means: string };

export async function funnel(period: PeriodValue): Promise<FunnelStage[]> {
  const events = since(period, 'e.occurred_at');
  const sessions = since(period, 's.started_at');
  const leads = since(period, 'i.created_at');

  const [stageRow, sessionRow, leadRow] = await Promise.all([
    queryOne<Record<string, number>>(
      `SELECT count(DISTINCT e.session_id) FILTER (WHERE e.name IN ('service_view','product_view','project_view','case_study_view'))::int AS detail_sessions,
              count(DISTINCT e.session_id) FILTER (WHERE e.name = 'cta_click')::int           AS cta_sessions,
              count(DISTINCT e.session_id) FILTER (WHERE e.name = 'form_start')::int          AS form_sessions,
              count(DISTINCT e.session_id) FILTER (WHERE e.name = 'form_submit_attempt')::int AS attempt_sessions
         FROM analytics_events e WHERE ${events.sql}`,
      events.values,
    ),
    queryOne<Record<string, number>>(
      `SELECT count(*)::int AS n FROM visitor_sessions s WHERE ${sessions.sql}`,
      sessions.values,
    ),
    queryOne<Record<string, number>>(
      `SELECT count(*)::int AS leads,
              count(*) FILTER (WHERE i.qualified_at IS NOT NULL)::int AS qualified,
              count(*) FILTER (WHERE i.stage = 'converted')::int AS converted
         FROM inquiries i WHERE ${leads.sql}`,
      leads.values,
    ),
  ]);

  return [
    {
      key: 'sessions',
      label: 'Tracked sessions',
      unit: 'sessions',
      n: sessionRow?.n ?? 0,
      means: MARKETING_METRICS.tracked_sessions,
    },
    {
      key: 'interest',
      label: 'Looked at something specific',
      unit: 'sessions',
      n: stageRow?.detail_sessions ?? 0,
      means: 'Sessions with at least one service, product, project or case study view.',
    },
    {
      key: 'intent',
      label: 'Clicked a call to action',
      unit: 'sessions',
      n: stageRow?.cta_sessions ?? 0,
      means: 'Sessions with at least one cta_click. Not every lead passes through one.',
    },
    {
      key: 'form',
      label: 'Started the form',
      unit: 'sessions',
      n: stageRow?.form_sessions ?? 0,
      means: MARKETING_METRICS.form_starts,
    },
    {
      key: 'leads',
      label: 'Leads received',
      unit: 'leads',
      n: leadRow?.leads ?? 0,
      means: MARKETING_METRICS.leads,
    },
    {
      key: 'qualified',
      label: 'Qualified',
      unit: 'leads',
      n: leadRow?.qualified ?? 0,
      means: MARKETING_METRICS.qualified,
    },
    {
      key: 'converted',
      label: 'Converted',
      unit: 'leads',
      n: leadRow?.converted ?? 0,
      means: MARKETING_METRICS.converted,
    },
  ];
}

/**
 * Consent and tracking coverage.
 *
 * What it reports: how many leads have a visitor behind them and how many do not, and how
 * many decisions are on record. What it refuses to report, and says instead of a number: a
 * consent acceptance rate. The denominator would be everyone who saw the banner, and this
 * system does not know who saw the banner — finding out would mean tracking the people who
 * said no.
 */
export async function trackingCoverage(): Promise<{
  leads: number;
  trackedLeads: number;
  campaignAttributedLeads: number;
  historicalUnknown: number;
  visitors: number;
  sessions: number;
  events: number;
}> {
  const row = await queryOne<Record<string, number>>(
    `SELECT (SELECT count(*)::int FROM inquiries)                                             AS leads,
            (SELECT count(*)::int FROM lead_visitors)                                        AS tracked_leads,
            (SELECT count(*)::int FROM lead_attribution WHERE provenance = 'campaign')        AS campaign_attributed,
            (SELECT count(*)::int FROM lead_attribution WHERE provenance = 'unknown')         AS historical_unknown,
            (SELECT count(*)::int FROM visitors WHERE withdrawn_at IS NULL)                   AS visitors,
            (SELECT count(*)::int FROM visitor_sessions)                                      AS sessions,
            (SELECT count(*)::int FROM analytics_events)                                      AS events`,
  );
  return {
    leads: row?.leads ?? 0,
    trackedLeads: row?.tracked_leads ?? 0,
    campaignAttributedLeads: row?.campaign_attributed ?? 0,
    historicalUnknown: row?.historical_unknown ?? 0,
    visitors: row?.visitors ?? 0,
    sessions: row?.sessions ?? 0,
    events: row?.events ?? 0,
  };
}

/** Recent events, for the diagnostics workspace. Bounded, and without identifiers. */
export async function recentEvents(limit = 25): Promise<
  { name: string; path: string; occurred_at: Date; utm_campaign: string; has_visitor: boolean }[]
> {
  return query(
    `SELECT name, path, occurred_at, utm_campaign, (visitor_id IS NOT NULL) AS has_visitor
       FROM analytics_events ORDER BY occurred_at DESC, id DESC LIMIT ${Number(limit)}`,
  );
}
