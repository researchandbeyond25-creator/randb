import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { query, queryOne } from '@/lib/db';
import { formatDateTime } from '@/lib/format';
import { BUDGET_RANGES, labelOf } from '@/lib/options';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { EmptyState } from '@/components/admin/kit/feedback';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { StatusPill, VisibilityPill } from '@/components/admin/kit/status';
import { IconChart } from '@/components/admin/icons';

/**
 * GP-03 — the Business Growth Command Center.
 *
 * Every figure on this page is a SELECT against this website's own database. There is
 * no revenue, no visitor count, no conversion rate and no trend line, because nothing
 * in this system records them — the site has no analytics and no billing. The brief
 * requires an unavailable metric be shown as unavailable rather than as zero, so the
 * pipeline card states plainly what is and is not measured here.
 *
 * The one comparison shown is real: inquiries in the last 30 days against the 30 days
 * before that, both counted from inquiries.created_at.
 */

type Counts = {
  total: number;
  pending: number;
  in_review: number;
  completed: number;
  last7: number;
  last30: number;
  prev30: number;
  /** Whole days the oldest pending request has waited, computed by the database. */
  oldest_pending_days: number | null;
};

type ContentCounts = {
  services_total: number;
  services_active: number;
  testimonials_total: number;
  testimonials_active: number;
  faqs_total: number;
  faqs_active: number;
};

type RecentRow = {
  id: number;
  ref_code: string;
  name: string;
  service_title: string;
  budget_range: string;
  status: string;
  created_at: Date;
};

type ServiceDemand = { service_title: string; n: number };

export default async function DashboardPage() {
  await requireAdmin();

  const [counts, content, recent, demand] = await Promise.all([
    queryOne<Counts>(`
      SELECT
        COUNT(*)::int                                                        AS total,
        COUNT(*) FILTER (WHERE status = 'pending')::int                      AS pending,
        COUNT(*) FILTER (WHERE status = 'in_review')::int                    AS in_review,
        COUNT(*) FILTER (WHERE status = 'completed')::int                    AS completed,
        COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int  AS last7,
        COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS last30,
        COUNT(*) FILTER (
          WHERE created_at <= now() - interval '30 days'
            AND created_at >  now() - interval '60 days'
        )::int                                                               AS prev30,
        EXTRACT(DAY FROM now() - MIN(created_at) FILTER (WHERE status = 'pending'))::int AS oldest_pending_days
      FROM inquiries
    `),
    queryOne<ContentCounts>(`
      SELECT
        (SELECT COUNT(*)::int FROM services)                        AS services_total,
        (SELECT COUNT(*)::int FROM services WHERE is_active)        AS services_active,
        (SELECT COUNT(*)::int FROM testimonials)                    AS testimonials_total,
        (SELECT COUNT(*)::int FROM testimonials WHERE is_active)    AS testimonials_active,
        (SELECT COUNT(*)::int FROM faqs)                            AS faqs_total,
        (SELECT COUNT(*)::int FROM faqs WHERE is_active)            AS faqs_active
    `),
    query<RecentRow>(
      `SELECT id, ref_code, name, service_title, budget_range, status, created_at
         FROM inquiries ORDER BY created_at DESC LIMIT 6`,
    ),
    query<ServiceDemand>(
      `SELECT service_title, COUNT(*)::int AS n
         FROM inquiries
        WHERE created_at > now() - interval '90 days'
          AND service_title <> ''
        GROUP BY service_title
        ORDER BY n DESC, service_title ASC
        LIMIT 5`,
    ),
  ]);

  const last30 = counts?.last30 ?? 0;
  const prev30 = counts?.prev30 ?? 0;
  const change = last30 - prev30;

  // Counted by Postgres rather than here: the page is a server component, and reading
  // the wall clock during render is impure.
  const oldestPendingDays = counts?.oldest_pending_days ?? null;

  const demandMax = demand.reduce((max, row) => Math.max(max, row.n), 0);

  return (
    <>
      <PageHeader
        title="Business overview"
        description="Everything on this page is counted from this website's own records."
      />

      {/* --- demand ------------------------------------------------------- */}
      <section aria-labelledby="demand-heading">
        <h2 id="demand-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Incoming demand
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Requests, last 30 days"
            value={last30}
            href="/admin/inquiries"
            compare={
              prev30 === 0 && last30 === 0
                ? 'None in the previous 30 days either'
                : `${prev30} in the 30 days before that (${change >= 0 ? '+' : ''}${change})`
            }
          />
          <MetricCard
            label="Awaiting a reply"
            value={counts?.pending ?? 0}
            href="/admin/inquiries?status=pending"
            compare={
              oldestPendingDays === null
                ? 'Nothing waiting'
                : oldestPendingDays === 0
                  ? 'Oldest arrived today'
                  : `Oldest has waited ${oldestPendingDays} day${oldestPendingDays === 1 ? '' : 's'}`
            }
          />
          <MetricCard
            label="In review"
            value={counts?.in_review ?? 0}
            href="/admin/inquiries?status=in_review"
          />
          <MetricCard
            label="Completed"
            value={counts?.completed ?? 0}
            href="/admin/inquiries?status=completed"
            compare={`${counts?.total ?? 0} received in total`}
          />
        </div>
      </section>

      {/* --- what is not measured ------------------------------------------ */}
      <section aria-labelledby="unmeasured-heading" className="mt-6">
        <h2
          id="unmeasured-heading"
          className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase"
        >
          Not measured by this system
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Website visitors"
            value={null}
            unavailableReason="The site runs no analytics or tracking scripts, so visits are not counted anywhere."
          />
          <MetricCard
            label="Conversion rate"
            value={null}
            unavailableReason="A conversion rate needs a visitor count, which is not recorded."
          />
          <MetricCard
            label="Revenue"
            value={null}
            unavailableReason="No invoicing or payment data is stored in this database."
          />
          <MetricCard
            label="Campaign performance"
            value={null}
            unavailableReason="UTM parameters are forwarded with an inquiry but no campaign spend or impression data exists to measure against."
          />
        </div>
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* --- latest requests --------------------------------------------- */}
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Latest requests"
            actions={
              <Link href="/admin/inquiries" className="ad-btn ad-btn-ghost">
                View all
              </Link>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              title="No project requests yet"
              hint="Requests submitted through the website form appear here."
            />
          ) : (
            <ul>
              {recent.map((row) => (
                <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <Link href={`/admin/inquiries/${row.id}`} className="hover:bg-ad-hover block px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-heading font-semibold">{row.ref_code}</span>
                      <StatusPill status={row.status} />
                    </div>
                    <p className="text-ink mt-1 text-[0.9rem]">
                      <span data-customer="true">{row.name}</span>
                      <span className="text-subtle"> · </span>
                      {row.service_title || 'No service chosen'}
                    </p>
                    <p className="text-subtle mt-0.5 text-[0.82rem]">
                      {labelOf(BUDGET_RANGES, row.budget_range) || 'Budget not given'} ·{' '}
                      {formatDateTime(row.created_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-5">
          {/* --- service demand -------------------------------------------- */}
          <Panel className="overflow-hidden">
            <PanelHeader title="Most requested services" description="Last 90 days, by request count." />
            {demand.length === 0 ? (
              <EmptyState
                title="Nothing to compare yet"
                hint="This fills in once requests name a service."
                icon={<IconChart size={22} />}
              />
            ) : (
              <ul className="space-y-3 px-5 py-4">
                {demand.map((row) => (
                  <li key={row.service_title}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-ink min-w-0 truncate text-[0.88rem]">{row.service_title}</span>
                      <span className="text-heading shrink-0 text-[0.88rem] font-semibold">{row.n}</span>
                    </div>
                    <div
                      className="mt-1.5 h-1.5 overflow-hidden rounded-full"
                      style={{ background: 'var(--rb-ad-head)' }}
                      role="presentation"
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${demandMax ? Math.round((row.n / demandMax) * 100) : 0}%`,
                          background: 'var(--rb-accent)',
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* --- website content ------------------------------------------- */}
          <Panel className="overflow-hidden">
            <PanelHeader title="Website content" description="What the public pages are showing." />
            <ul>
              {[
                {
                  label: 'Services',
                  href: '/admin/services',
                  active: content?.services_active ?? 0,
                  total: content?.services_total ?? 0,
                },
                {
                  label: 'Testimonials',
                  href: '/admin/testimonials',
                  active: content?.testimonials_active ?? 0,
                  total: content?.testimonials_total ?? 0,
                },
                {
                  label: 'FAQs',
                  href: '/admin/faqs',
                  active: content?.faqs_active ?? 0,
                  total: content?.faqs_total ?? 0,
                },
              ].map((row) => (
                <li key={row.label} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <Link
                    href={row.href}
                    className="hover:bg-ad-hover flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <span className="text-ink text-[0.9rem] font-medium">{row.label}</span>
                    <span className="flex items-center gap-2.5">
                      <span className="text-muted text-[0.85rem]">
                        {row.active} of {row.total} visible
                      </span>
                      <VisibilityPill active={row.active > 0} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <p className="text-subtle mt-6 text-[0.8rem]">
        Figures come from the inquiries, services, testimonials and FAQ tables at the moment this page loaded.
      </p>
    </>
  );
}
