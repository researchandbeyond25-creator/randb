import Link from 'next/link';
import { IconInfo, IconWarning } from '../icons';

/**
 * GP-03 — the four states every data surface must be able to show.
 *
 * Empty, loading, error and unavailable. The last one matters most: the brief forbids
 * showing a metric the database cannot answer as zero, because a zero is a business
 * claim. Unavailable says so instead.
 */

export function EmptyState({
  title,
  hint,
  href,
  cta,
  icon,
}: {
  title: string;
  hint?: string;
  href?: string;
  cta?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-14 text-center">
      {icon ? <div className="text-subtle mb-3 flex justify-center">{icon}</div> : null}
      <p className="text-heading font-semibold">{title}</p>
      {hint ? <p className="text-muted mx-auto mt-1.5 max-w-sm text-[0.9rem]">{hint}</p> : null}
      {href && cta ? (
        <Link href={href} className="ad-btn ad-btn-primary mt-5">
          {cta}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Skeleton rows. Static blocks, not a shimmer: a shimmering placeholder is animation
 * for its own sake and the reduced-motion rule would have to suppress it anyway.
 */
export function LoadingState({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="px-5 py-4">
      <span className="sr-only">{label}</span>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="h-9 rounded-md"
            style={{ background: 'var(--rb-ad-hover)', opacity: 1 - i * 0.12 }}
          />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({
  title = 'Could not load this',
  detail,
  retryHref,
}: {
  title?: string;
  /** A short, non-sensitive description. Never a raw database or stack message. */
  detail?: string;
  retryHref?: string;
}) {
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <div className="mb-3 flex justify-center" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
        <IconWarning size={22} />
      </div>
      <p className="text-heading font-semibold">{title}</p>
      {detail ? <p className="text-muted mx-auto mt-1.5 max-w-sm text-[0.9rem]">{detail}</p> : null}
      {retryHref ? (
        <Link href={retryHref} className="ad-btn ad-btn-ghost mt-5">
          Try again
        </Link>
      ) : null}
    </div>
  );
}

/**
 * A metric the database cannot answer. Rendered in place of a number so the dashboard
 * never implies a measurement it does not have.
 */
export function Unavailable({ why }: { why: string }) {
  return (
    <span className="text-subtle inline-flex items-center gap-1.5 text-[0.9rem] font-medium" title={why}>
      <IconInfo size={14} />
      Not tracked
    </span>
  );
}

export type MessageTone = 'info' | 'success' | 'warning' | 'danger';

/** A banner above a form or list. `role="alert"` only for the tones that need it. */
export function InlineMessage({
  tone = 'info',
  children,
  className = '',
}: {
  tone?: MessageTone;
  children: React.ReactNode;
  className?: string;
}) {
  if (!children) return null;
  const urgent = tone === 'danger' || tone === 'warning';
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      data-tone={tone}
      className={`ad-message ${className}`}
    >
      {children}
    </div>
  );
}
