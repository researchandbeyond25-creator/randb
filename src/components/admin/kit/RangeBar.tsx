import Link from 'next/link';
import { Panel } from './surfaces';
import { describeRange, previousRange, RANGE_PRESETS, type DateRange } from '@/lib/bi/range';

/**
 * GP-07.1 — the reporting date-range control.
 *
 * One control, used by every report screen, so a reader never has to work out whether two
 * screens are showing the same window. It states three things the reader would otherwise
 * have to assume:
 *
 *   * the dates actually in force, not just the preset's name,
 *   * that the boundaries are Asia/Dhaka calendar days,
 *   * the exact previous window a comparison is against.
 *
 * It is links rather than a form, so a range is a URL: shareable, bookmarkable, and the
 * same URL a drill-down link carries into the operational workspace.
 */
export function RangeBar({
  basePath,
  range,
  extra = '',
}: {
  basePath: string;
  range: DateRange;
  /** Extra query parameters to preserve, e.g. `&owner=3`. */
  extra?: string;
}) {
  const prev = previousRange(range);
  const active = RANGE_PRESETS.find(
    (preset) => range.label === preset.label,
  )?.value;

  return (
    <Panel className="mb-5 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted mr-1 text-[0.8rem] font-semibold tracking-wide uppercase">Range</span>
        {RANGE_PRESETS.map((preset) => (
          <Link
            key={preset.value}
            href={`${basePath}?preset=${preset.value}${extra}`}
            aria-current={active === preset.value ? 'true' : undefined}
            data-on={active === preset.value ? 'true' : 'false'}
            className="ad-chip"
          >
            {preset.label}
          </Link>
        ))}
      </div>
      <form action={basePath} method="get" className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-[0.8rem]">
          <span className="text-muted block font-semibold">From</span>
          <input type="date" name="from" defaultValue={range.from} className="ad-input mt-1" />
        </label>
        <label className="text-[0.8rem]">
          <span className="text-muted block font-semibold">To</span>
          <input type="date" name="to" defaultValue={range.to} className="ad-input mt-1" />
        </label>
        <button type="submit" className="ad-btn ad-btn-ghost">
          Apply dates
        </button>
      </form>
      <p className="text-subtle mt-2.5 text-[0.8rem]">
        Showing <strong>{describeRange(range)}</strong> in Asia/Dhaka. Comparisons are against the previous{' '}
        {range.days === 1 ? 'day' : `${range.days} days`} — {prev.from} to {prev.to}.
      </p>
    </Panel>
  );
}

/**
 * A change figure, rendered honestly.
 *
 * A change from zero has no percentage, and this says "from 0" rather than inventing
 * "+100%". A zero change is shown as "no change" rather than "0%", which reads as a
 * measurement rather than as an absence of one.
 */
export function ChangeNote({
  change,
  previous,
  unit = '',
}: {
  change: number | null;
  previous: number;
  unit?: string;
}) {
  if (change === null) {
    return (
      <span className="text-subtle text-[0.8rem]">
        {previous === 0 ? `none in the previous period` : `${previous}${unit} previously`}
      </span>
    );
  }
  if (change === 0) {
    return <span className="text-subtle text-[0.8rem]">no change from {previous}{unit}</span>;
  }
  return (
    <span className={`text-[0.8rem] ${change > 0 ? 'text-success' : 'text-danger'}`}>
      {change > 0 ? '+' : ''}
      {change}% from {previous}
      {unit}
    </span>
  );
}

/** A percentage, or the reason there isn't one. Never 0% for an empty denominator. */
export function RateValue({ value, empty }: { value: number | null; empty: string }) {
  if (value === null) return <span className="text-subtle text-[0.85rem]">{empty}</span>;
  return <span className="font-display text-heading text-[1.5rem] leading-none font-semibold">{value}%</span>;
}
