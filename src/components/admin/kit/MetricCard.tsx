import Link from 'next/link';
import { Unavailable } from './feedback';

/**
 * GP-03 — a dashboard metric.
 *
 * `value` of null means the database cannot answer the question. The card then says
 * so, with the reason on hover, instead of printing a zero. A zero is a measurement;
 * "not tracked" is the truth, and the brief requires the difference be visible.
 *
 * There are no trend arrows or percentage deltas anywhere in this component. The
 * inquiries table has a created_at, so a period-over-period count is real and is
 * passed in as `compare`; anything richer would be invented.
 */

export function MetricCard({
  label,
  value,
  unavailableReason,
  hint,
  href,
  compare,
}: {
  label: string;
  /** null when the figure is not something this system measures. */
  value: number | string | null;
  unavailableReason?: string;
  hint?: string;
  href?: string;
  /** A real, computed comparison, e.g. "12 in the previous 30 days". Never estimated. */
  compare?: string;
}) {
  const body = (
    <>
      <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">{label}</p>
      <div className="mt-2">
        {value === null ? (
          <Unavailable why={unavailableReason ?? 'This figure is not recorded by the website database.'} />
        ) : (
          <span className="font-display text-heading text-[1.9rem] leading-none font-semibold">{value}</span>
        )}
      </div>
      {compare ? <p className="text-subtle mt-2 text-[0.82rem]">{compare}</p> : null}
      {hint ? <p className="text-muted mt-1.5 text-[0.84rem]">{hint}</p> : null}
    </>
  );

  if (!href) return <div className="ad-card p-4">{body}</div>;

  return (
    <Link href={href} className="ad-card ad-metric-link block p-4">
      {body}
    </Link>
  );
}
