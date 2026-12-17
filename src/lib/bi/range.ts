import { BUSINESS_TZ } from '../crm/leads';

/**
 * GP-07.1 — reporting date ranges, in the business timezone.
 *
 * GP-05's `PERIODS` are relative windows ("last 30 days") computed as `now() - interval`.
 * They are correct for a dashboard and wrong for a report, because "last 30 days" moves
 * between two people opening the same screen and cannot be compared with anything. A
 * report needs *dates*: a first day, a last day, and an equivalent previous window.
 *
 * Both exist, and they do not compete. The dashboard keeps the relative windows; the
 * reporting workspace uses the ranges here. One conversion helper
 * (`rangeForPeriod`) maps a relative window onto an explicit range so a drill-down from
 * the dashboard lands on the same set of leads it came from.
 *
 * Every boundary is an **Asia/Dhaka calendar day**. `from` is inclusive at 00:00:00 local
 * and `to` is inclusive of the whole day, which the SQL expresses as `< to + 1 day`. A
 * report that silently used UTC days would put a late-evening Dhaka inquiry in the wrong
 * day, and the owner's "yesterday" would not be yesterday.
 */

export type DateRange = {
  /** Inclusive first day, YYYY-MM-DD in Asia/Dhaka. */
  from: string;
  /** Inclusive last day, YYYY-MM-DD in Asia/Dhaka. */
  to: string;
  label: string;
  /** Whole days covered, inclusive of both ends. Used for the previous equivalent range. */
  days: number;
};

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** Today in the business timezone, as YYYY-MM-DD. Never the server's local date. */
export function businessToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_SHAPE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Calendar-day arithmetic on a plain date string, with no timezone drift. */
export function addDays(date: string, delta: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + delta);
  return parsed.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.floor((b - a) / 86_400_000) + 1;
}

export const RANGE_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: '12m', label: 'Last 12 months' },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]['value'];

export function isRangePreset(value: unknown): value is RangePreset {
  return typeof value === 'string' && RANGE_PRESETS.some((p) => p.value === value);
}

/** The maximum span a single report may cover. A bound, so no query can be unbounded. */
export const MAX_RANGE_DAYS = 400;

export function presetRange(preset: RangePreset, today = businessToday()): DateRange {
  const label = RANGE_PRESETS.find((p) => p.value === preset)?.label ?? preset;
  switch (preset) {
    case 'today':
      return { from: today, to: today, label, days: 1 };
    case '7d':
      return { from: addDays(today, -6), to: today, label, days: 7 };
    case '90d':
      return { from: addDays(today, -89), to: today, label, days: 90 };
    case '12m': {
      const from = addDays(today, -364);
      return { from, to: today, label, days: 365 };
    }
    case 'month': {
      const from = `${today.slice(0, 7)}-01`;
      return { from, to: today, label, days: daysBetween(from, today) };
    }
    case 'last_month': {
      const firstOfThis = `${today.slice(0, 7)}-01`;
      const to = addDays(firstOfThis, -1);
      const from = `${to.slice(0, 7)}-01`;
      return { from, to, label, days: daysBetween(from, to) };
    }
    case '30d':
    default:
      return { from: addDays(today, -29), to: today, label: label ?? 'Last 30 days', days: 30 };
  }
}

/**
 * Resolves whatever arrived in the query string into a range that is always valid.
 *
 * Explicit `from`/`to` win over a preset. A reversed pair is swapped rather than rejected,
 * an over-long span is trimmed to `MAX_RANGE_DAYS`, and anything unparseable falls back to
 * the 30-day preset. A report screen must always render something; refusing to draw
 * because a URL was edited by hand helps nobody.
 */
export function resolveRange(
  params: { preset?: string; from?: string; to?: string },
  today = businessToday(),
): DateRange {
  if (isDateString(params.from) && isDateString(params.to)) {
    const [start, to] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
    // An over-long span is trimmed from the start, keeping the end the caller asked for.
    const from = daysBetween(start, to) > MAX_RANGE_DAYS ? addDays(to, -(MAX_RANGE_DAYS - 1)) : start;
    return { from, to, label: `${from} to ${to}`, days: daysBetween(from, to) };
  }
  if (isRangePreset(params.preset)) return presetRange(params.preset, today);
  return presetRange('30d', today);
}

/**
 * The previous equivalent range: the same number of days, ending the day before `from`.
 *
 * "Equivalent" is doing real work here. Comparing a 30-day window with a calendar month,
 * or with "the same window last year", gives a percentage that looks precise and means
 * nothing. Same length, immediately before, every time — and the comparison is labelled
 * with its actual dates so the reader can see what they are being compared against.
 */
export function previousRange(range: DateRange): DateRange {
  const to = addDays(range.from, -1);
  const from = addDays(to, -(range.days - 1));
  return { from, to, label: `${from} to ${to}`, days: range.days };
}

/**
 * The SQL fragment for "this timestamp falls inside the range, in business time".
 *
 * Written as a half-open interval on the local date so an index on the timestamp column
 * can still be used — `(col AT TIME ZONE ...)::date BETWEEN ...` would force a per-row
 * computation and a sequential scan.
 */
export function rangeClause(
  range: DateRange,
  column: string,
  nextParam: number,
): { sql: string; values: unknown[] } {
  return {
    sql: `${column} >= ($${nextParam}::date AT TIME ZONE '${BUSINESS_TZ}') AND ${column} < (($${nextParam + 1}::date + 1) AT TIME ZONE '${BUSINESS_TZ}')`,
    values: [range.from, range.to],
  };
}

/** A human label for a range, for headings and comparison captions. */
export function describeRange(range: DateRange): string {
  if (range.from === range.to) return range.from;
  return `${range.from} to ${range.to} (${range.days} days)`;
}
