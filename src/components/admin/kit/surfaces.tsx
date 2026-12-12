import Link from 'next/link';

/**
 * GP-03 — page and panel surfaces.
 *
 * Server components: no state, no client bundle. Every admin screen is built from
 * PageHeader + one or more Panels, which is what gives the panel a single rhythm
 * instead of each route inventing its own spacing.
 */

export function PageHeader({
  title,
  description,
  actions,
  meta,
}: {
  title: string;
  description?: string;
  /** Primary and secondary buttons, right-aligned on wide screens. */
  actions?: React.ReactNode;
  /** Small counts or status chips shown under the title. */
  meta?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-display text-heading text-[1.45rem] leading-tight font-semibold">{title}</h1>
        {description ? <p className="text-muted mt-1 max-w-2xl text-[0.92rem]">{description}</p> : null}
        {meta ? <div className="mt-2.5 flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  children,
  className = '',
  padded = false,
}: {
  children: React.ReactNode;
  className?: string;
  /** Adds the standard inner padding. Leave off for tables, which pad their own cells. */
  padded?: boolean;
}) {
  return <div className={`ad-card ${padded ? 'p-5' : ''} ${className}`}>{children}</div>;
}

export function PanelHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5"
      style={{ borderBottom: '1px solid var(--rb-ad-line)' }}
    >
      <div className="min-w-0">
        <h2 className="font-display text-heading text-[1rem] font-semibold">{title}</h2>
        {description ? <p className="text-muted mt-0.5 text-[0.86rem]">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A two-column working layout: the form on the left, guidance or preview on the right. */
export function SplitLayout({ main, aside }: { main: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">{main}</div>
      <div className="min-w-0 xl:sticky xl:top-20">{aside}</div>
    </div>
  );
}

export function LinkButton({
  href,
  children,
  variant = 'ghost',
}: {
  href: string;
  children: React.ReactNode;
  variant?: 'primary' | 'ghost';
}) {
  return (
    <Link href={href} className={`ad-btn ${variant === 'primary' ? 'ad-btn-primary' : 'ad-btn-ghost'}`}>
      {children}
    </Link>
  );
}
