import { query, queryOne, transaction } from '@/lib/db';
import type { ConsentDecisions, ConsentSource, ConsentState } from './state';

/**
 * Reading and writing what the consent tables hold.
 *
 * The browser's signed cookie is what enforcement reads on every request; these rows are
 * the record of the decision — what was agreed, against which published wording, and
 * when. Keeping both is the point: the cookie can be cleared by the visitor at any time,
 * and clearing it must not erase the fact that a decision was once taken.
 */

export type ConsentPolicy = {
  version: string;
  effectiveFrom: string;
  headlineBn: string;
  headlineEn: string;
  bodyBn: string;
  bodyEn: string;
  categories: Record<string, Record<string, string>>;
  privacyPath: string;
  cookiePath: string;
  changeSummaryBn: string;
  changeSummaryEn: string;
};

export type ConsentSettings = {
  consentLifetimeDays: number;
  recordRetentionDays: number;
  visitorRetentionDays: number;
  sessionRetentionDays: number;
  eventRetentionDays: number;
  deliveryRetentionDays: number;
  sessionTimeoutMinutes: number;
};

/**
 * The fallback used when the database cannot be reached.
 *
 * It matters which way this fails. A failure here means the site cannot tell what the
 * current policy is, so it cannot know whether a decision is current — and the safe
 * answer to "may I track this person?" when the answer is unknown is no. The version is
 * deliberately one no record will match, which makes every existing decision stale and
 * every category denied until the database answers again.
 */
export const UNAVAILABLE_POLICY_VERSION = 'unavailable';

export const DEFAULT_SETTINGS: ConsentSettings = {
  consentLifetimeDays: 180,
  recordRetentionDays: 730,
  visitorRetentionDays: 400,
  sessionRetentionDays: 180,
  eventRetentionDays: 180,
  deliveryRetentionDays: 90,
  sessionTimeoutMinutes: 30,
};

type PolicyRow = {
  version: string;
  effective_from: Date;
  headline_bn: string;
  headline_en: string;
  body_bn: string;
  body_en: string;
  categories: Record<string, Record<string, string>>;
  privacy_path: string;
  cookie_path: string;
  change_summary_bn: string;
  change_summary_en: string;
};

export async function currentPolicy(): Promise<ConsentPolicy | null> {
  const row = await queryOne<PolicyRow>(
    `SELECT version, effective_from, headline_bn, headline_en, body_bn, body_en, categories,
            privacy_path, cookie_path, change_summary_bn, change_summary_en
       FROM consent_policies WHERE is_current ORDER BY effective_from DESC LIMIT 1`,
  );
  if (!row) return null;
  return {
    version: row.version,
    effectiveFrom: row.effective_from.toISOString(),
    headlineBn: row.headline_bn,
    headlineEn: row.headline_en,
    bodyBn: row.body_bn,
    bodyEn: row.body_en,
    categories: row.categories ?? {},
    privacyPath: row.privacy_path,
    cookiePath: row.cookie_path,
    changeSummaryBn: row.change_summary_bn,
    changeSummaryEn: row.change_summary_en,
  };
}

export async function consentSettings(): Promise<ConsentSettings> {
  const row = await queryOne<Record<string, number>>(
    `SELECT consent_lifetime_days, record_retention_days, visitor_retention_days,
            session_retention_days, event_retention_days, delivery_retention_days,
            session_timeout_minutes
       FROM consent_settings WHERE id = 1`,
  );
  if (!row) return DEFAULT_SETTINGS;
  return {
    consentLifetimeDays: row.consent_lifetime_days,
    recordRetentionDays: row.record_retention_days,
    visitorRetentionDays: row.visitor_retention_days,
    sessionRetentionDays: row.session_retention_days,
    eventRetentionDays: row.event_retention_days,
    deliveryRetentionDays: row.delivery_retention_days,
    sessionTimeoutMinutes: row.session_timeout_minutes,
  };
}

/**
 * Stores one decision and retires the previous one for the same receipt.
 *
 * In a transaction, because the two halves are one fact: a superseded row with no
 * replacement, or two live rows for one receipt, would both make "what is permitted now?"
 * unanswerable. The unique partial index in 0005 is the backstop.
 */
export async function recordDecision(input: {
  receiptId: string;
  policyVersion: string;
  decisions: ConsentDecisions;
  source: ConsentSource;
  locale: 'bn' | 'en';
}): Promise<{ id: number; decidedAt: string }> {
  return transaction(async (client) => {
    const previous = await client.query<{ id: number }>(
      `UPDATE consent_records SET superseded_at = now(), updated_at = now()
        WHERE receipt_id = $1 AND superseded_at IS NULL
        RETURNING id`,
      [input.receiptId],
    );
    const inserted = await client.query<{ id: number; decided_at: Date }>(
      `INSERT INTO consent_records (receipt_id, policy_version, analytics, marketing, source, locale, replaces_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, decided_at`,
      [
        input.receiptId,
        input.policyVersion,
        input.decisions.analytics,
        input.decisions.marketing,
        input.source,
        input.locale,
        previous.rows[0]?.id ?? null,
      ],
    );
    return { id: inserted.rows[0].id, decidedAt: inserted.rows[0].decided_at.toISOString() };
  });
}

/** The decision in force for a receipt, read from the database rather than the cookie. */
export async function liveRecord(receiptId: string): Promise<{
  analytics: boolean;
  marketing: boolean;
  policyVersion: string;
  decidedAt: string;
  source: string;
} | null> {
  const row = await queryOne<{
    analytics: boolean;
    marketing: boolean;
    policy_version: string;
    decided_at: Date;
    source: string;
  }>(
    `SELECT analytics, marketing, policy_version, decided_at, source
       FROM consent_records WHERE receipt_id = $1 AND superseded_at IS NULL`,
    [receiptId],
  );
  if (!row) return null;
  return {
    analytics: row.analytics,
    marketing: row.marketing,
    policyVersion: row.policy_version,
    decidedAt: row.decided_at.toISOString(),
    source: row.source,
  };
}

/**
 * Figures for the consent coverage panel.
 *
 * Deliberately a count of decisions taken, not of visitors. There is no denominator of
 * "everyone who saw the banner", because counting the people who rejected would mean
 * tracking the people who rejected. The dashboard says so where it shows these numbers.
 */
export async function consentTotals(): Promise<{
  total: number;
  analyticsAllowed: number;
  marketingAllowed: number;
  rejectedAll: number;
  withdrawals: number;
  byVersion: { version: string; decisions: number }[];
}> {
  const totals = await queryOne<Record<string, number>>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE analytics)::int AS analytics_allowed,
            count(*) FILTER (WHERE marketing)::int AS marketing_allowed,
            count(*) FILTER (WHERE NOT analytics AND NOT marketing)::int AS rejected_all,
            count(*) FILTER (WHERE source = 'withdrawal')::int AS withdrawals
       FROM consent_records WHERE superseded_at IS NULL`,
  );
  const byVersion = await query<{ version: string; decisions: number }>(
    `SELECT policy_version AS version, count(*)::int AS decisions
       FROM consent_records WHERE superseded_at IS NULL
      GROUP BY policy_version ORDER BY policy_version DESC`,
  );
  return {
    total: totals?.total ?? 0,
    analyticsAllowed: totals?.analytics_allowed ?? 0,
    marketingAllowed: totals?.marketing_allowed ?? 0,
    rejectedAll: totals?.rejected_all ?? 0,
    withdrawals: totals?.withdrawals ?? 0,
    byVersion,
  };
}

/**
 * Removes the optional first-party identifiers a withdrawn permission covered.
 *
 * What this does: marks the visitor withdrawn and deletes its rows, which cascades to the
 * sessions and events that referenced it. What it cannot do, and what the privacy page
 * says instead of implying otherwise: reach into an advertising platform and erase data
 * delivered there earlier. Withdrawal stops future collection and removes what this
 * system holds. A deletion request to a third party is a separate thing, and it is
 * documented as a separate thing.
 */
export async function purgeVisitorsForReceipt(receiptId: string): Promise<{ visitors: number }> {
  const rows = await query<{ visitor_id: string }>(
    `DELETE FROM visitors WHERE consent_receipt_id = $1 RETURNING visitor_id`,
    [receiptId],
  );
  return { visitors: rows.length };
}

/** True when this state may create or keep a first-party analytics identifier. */
export function mayIdentify(state: ConsentState): boolean {
  return state.status === 'resolved' && state.analytics && state.receiptId !== null;
}
