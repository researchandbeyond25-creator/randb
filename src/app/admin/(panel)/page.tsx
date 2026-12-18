import { requirePermission } from '@/lib/access/guard';
import { aggregateScopeClause, can, recordScopeClause } from '@/lib/access/session';
import Link from 'next/link';
import { query, queryOne } from '@/lib/db';
import { formatDate, formatDateTime } from '@/lib/format';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { EmptyState } from '@/components/admin/kit/feedback';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill, VisibilityPill } from '@/components/admin/kit/status';
import { PriorityPill, ScoreBadge, SourcePill, StagePill } from '@/components/admin/crm/pills';
import { IconChart } from '@/components/admin/icons';
import { METRIC_DEFINITIONS, rate, snapshot } from '@/lib/crm/metrics';
import { listLeads } from '@/lib/crm/leads';
import { listTasks, taskCounts } from '@/lib/crm/tasks';

/**
 * GP-03, extended by GP-05 — the Business Growth Command Center.
 *
 * Every figure is a SELECT against this website's own database, with its definition
 * attached (`METRIC_DEFINITIONS`) so two screens cannot quietly mean different things by
 * the same word.
 *
 * The rules this page has kept since GP-03, and which GP-05 did not relax:
 *
 * * A figure the database cannot answer is shown as **not tracked**, never as zero. A zero
 *   is a measurement; "not tracked" is the truth.
 * * A rate with no denominator is null, not 0%. A period with no leads has no conversion
 *   rate — reporting 0% would tell the owner a campaign failed when it has not started.
 * * Nothing about visitors, spend, impressions, cost per acquisition or revenue, because
 *   none of them exists anywhere in this system.
 * * Converted counts a recorded business outcome, not a payment.
 */

type ContentCounts = {
  services_total: number;
  services_active: number;
  testimonials_total: number;
  testimonials_active: number;
  faqs_total: number;
  faqs_active: number;
};

export default async function DashboardPage() {
  const admin = await requirePermission('dashboard.view');

  /**
   * GP-08.1 — which figures this person is allowed to be told.
   *
   * `dashboard.view` opens this screen. Whether its counters are counted across the whole
   * business or inside this administrator's own record scope is a separate permission,
   * `dashboard.company_metrics`, and the answer is applied inside every query below
   * rather than by hiding company-wide numbers that were already fetched. The screen then
   * says which of the two it is showing, because an unlabelled total is a total two people
   * will read differently.
   */
  const scope = aggregateScopeClause(admin, 'i', 1);
  const companyWide = scope.companyWide;
  const seesContent = can(admin, 'content.view');

  /**
   * GP-08.2-R — counted figures and lead records are two different questions.
   *
   * `scope` above answers the first. The second is answered by `leads.view` plus
   * `recordScope`, and the panels that show individual leads and follow-ups are not
   * fetched at all without it: an administrator may hold `dashboard.view` and even
   * `dashboard.company_metrics` while holding no right to a single lead record, and a
   * company-wide total must not become a company-wide list.
   */
  const seesLeads = can(admin, 'leads.view');
  const recordScope = recordScopeClause(admin, 'i', 1);

  const [counts, tasks, dueSoon, recent, attention, content, demand] = await Promise.all([
    snapshot('30d', scope),
    taskCounts(admin.id, scope),
    // Record-bearing: the record scope, never the aggregate one, and only with `leads.view`.
    seesLeads ? listTasks('overdue', { ownerId: admin.id, limit: 5, scope: recordScope }) : Promise.resolve([]),
    seesLeads ? listLeads({ viewer: admin, sort: 'newest' }, 1) : Promise.resolve(null),
    // What actually needs a person: open, nobody assigned, oldest first.
    seesLeads
      ? listLeads({ viewer: admin, stage: 'open', owner: 'unassigned', sort: 'oldest' }, 1)
      : Promise.resolve(null),
    // The website-content panel is CMS information, so it follows the CMS permission
    // rather than this screen's. Someone who cannot open the CMS is not shown its counts.
    seesContent
      ? queryOne<ContentCounts>(`
      SELECT
        (SELECT COUNT(*)::int FROM services)                        AS services_total,
        (SELECT COUNT(*)::int FROM services WHERE is_active)        AS services_active,
        (SELECT COUNT(*)::int FROM testimonials)                    AS testimonials_total,
        (SELECT COUNT(*)::int FROM testimonials WHERE is_active)    AS testimonials_active,
        (SELECT COUNT(*)::int FROM faqs)                            AS faqs_total,
        (SELECT COUNT(*)::int FROM faqs WHERE is_active)            AS faqs_active
    `)
      : Promise.resolve(null),
    query<{ service_title: string; n: number }>(
      `SELECT COALESCE(NULLIF(i.interest_title, ''), i.service_title) AS service_title, COUNT(*)::int AS n
         FROM inquiries i
        WHERE ${scope.sql}
          AND i.created_at > now() - interval '90 days'
          AND COALESCE(NULLIF(i.interest_title, ''), i.service_title) <> ''
        GROUP BY 1
        ORDER BY n DESC, 1 ASC
        LIMIT 5`,
      scope.values,
    ),
  ]);

  const change = counts.period_leads - counts.prev_period_leads;
  const conversionRate = rate(counts.period_converted, counts.period_leads);
  const demandMax = demand.reduce((max, row) => Math.max(max, row.n), 0);
  const recentLeads = recent?.rows.slice(0, 6) ?? [];
  const attentionRows = attention?.rows.slice(0, 5) ?? [];

  return (
    <>
      <PageHeader
        title="Business overview"
        description={
          companyWide
            ? "Company-wide. Everything on this page is counted from this website's own records."
            : 'Your leads only. These figures count the leads you are allowed to open, not the whole business.'
        }
        actions={
          <>
            <LinkButton href="/admin/leads/follow-ups">Follow-ups</LinkButton>
            <LinkButton href="/admin/leads" variant="primary">
              Leads
            </LinkButton>
          </>
        }
      />

      {/* --- the pipeline -------------------------------------------------- */}
      <section aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Pipeline
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="New leads, last 30 days"
            value={counts.period_leads}
            href="/admin/leads"
            hint={METRIC_DEFINITIONS.new_leads}
            compare={
              counts.prev_period_leads === 0 && counts.period_leads === 0
                ? 'None in the previous 30 days either'
                : `${counts.prev_period_leads} in the 30 days before (${change >= 0 ? '+' : ''}${change})`
            }
          />
          <MetricCard
            label="Nobody assigned"
            value={counts.unassigned}
            href="/admin/leads?owner=unassigned&stage=open"
            hint={METRIC_DEFINITIONS.unassigned}
          />
          <MetricCard
            label="Active opportunities"
            value={counts.active}
            href="/admin/leads?stage=active"
            hint={METRIC_DEFINITIONS.active}
          />
          <MetricCard
            label="Converted"
            value={counts.converted}
            href="/admin/leads?stage=converted"
            hint={METRIC_DEFINITIONS.converted}
            compare={`${counts.total} leads received in total`}
          />
        </div>
      </section>

      {/* --- today's work --------------------------------------------------- */}
      <section aria-labelledby="work-heading" className="mt-6">
        <h2 id="work-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          What needs doing
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Follow-ups overdue"
            value={tasks.overdue}
            href="/admin/leads/follow-ups?view=overdue"
            hint={METRIC_DEFINITIONS.overdue}
            compare={`${tasks.mine_overdue} of them yours`}
          />
          <MetricCard
            label="Due today"
            value={tasks.today}
            href="/admin/leads/follow-ups?view=today"
            hint={METRIC_DEFINITIONS.due_today}
            compare={`${tasks.mine_today} of them yours`}
          />
          <MetricCard
            label="Not yet assessed"
            value={counts.unassessed}
            href="/admin/leads/qualification"
            hint="No qualification answers recorded. Unknown, not poor."
          />
          <MetricCard
            label="Converted, last 30 days"
            value={conversionRate === null ? null : `${conversionRate}%`}
            unavailableReason="No leads arrived in the last 30 days, so there is nothing to divide by. That is not the same as 0%."
            hint={METRIC_DEFINITIONS.conversion_rate}
            compare={`${counts.period_converted} of ${counts.period_leads} in the period`}
          />
        </div>
        <p className="text-subtle mt-2.5 text-[0.8rem]">
          Follow-ups are reminders inside this panel. Nothing is emailed or messaged on a schedule — this website has no
          background job runner.
        </p>
      </section>

      {/* --- what is not measured ------------------------------------------- */}
      <section aria-labelledby="unmeasured-heading" className="mt-6">
        <h2 id="unmeasured-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Not measured by this system
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Website visitors"
            value={null}
            unavailableReason="The site runs no analytics and no tracking scripts, so visits are not counted anywhere."
          />
          <MetricCard
            label="Visitor conversion rate"
            value={null}
            unavailableReason="This needs a visitor count, which is not recorded. The lead conversion rate above is a different measure: it is a share of leads, not of visitors."
          />
          <MetricCard
            label="Revenue"
            value={null}
            unavailableReason="No invoicing or payment data is stored in this database. A converted lead records that the customer agreed to go ahead, not that anything was paid."
          />
          <MetricCard
            label="Advertising cost"
            value={null}
            unavailableReason="This website is connected to no advertising account. Campaign reporting here counts leads per campaign and stops there."
            hint="Leads per campaign are reported."
            href="/admin/marketing/campaigns"
          />
        </div>
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* --- latest leads ------------------------------------------------- */}
        {seesLeads ? (
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Latest leads"
            actions={
              <Link href="/admin/leads" className="ad-btn ad-btn-ghost">
                View all
              </Link>
            }
          />
          {recentLeads.length === 0 ? (
            <EmptyState title="No leads yet" hint="Enquiries submitted through the website appear here." />
          ) : (
            <ul>
              {recentLeads.map((row) => (
                <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <Link href={`/admin/leads/${row.id}`} className="hover:bg-ad-hover block px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-heading font-semibold">{row.ref_code}</span>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <StagePill stage={row.stage} />
                        <PriorityPill priority={row.priority} />
                      </span>
                    </div>
                    <p className="text-ink mt-1 text-[0.9rem]">
                      <span data-customer="true">{row.name}</span>
                      <span className="text-subtle"> · </span>
                      {row.interest_title || row.service_title || 'Nothing specified'}
                    </p>
                    <p className="text-subtle mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.82rem]">
                      <SourcePill source={row.source} />
                      <span>{formatDateTime(row.created_at)}</span>
                      <span>· {row.assigned_name ?? 'unassigned'}</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        ) : null}

        <div className="space-y-5">
          {/* --- unassigned queue ------------------------------------------ */}
          {seesLeads ? (
          <Panel className="overflow-hidden">
            <PanelHeader
              title="Waiting for an owner"
              description="Open leads nobody has picked up, longest waiting first."
              actions={
                <Link href="/admin/leads?owner=unassigned&stage=open" className="ad-btn ad-btn-ghost">
                  Queue
                </Link>
              }
            />
            {attentionRows.length === 0 ? (
              <EmptyState title="Every open lead has an owner" hint="Nothing is sitting unclaimed." />
            ) : (
              <ul>
                {attentionRows.map((row) => (
                  <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <Link href={`/admin/leads/${row.id}`} className="hover:bg-ad-hover block px-5 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-heading text-[0.88rem] font-semibold">{row.ref_code}</span>
                        <Pill tone={row.age_days > 2 ? 'danger' : 'warning'}>
                          {row.age_days === 0 ? 'today' : `${row.age_days}d waiting`}
                        </Pill>
                      </div>
                      <p className="text-ink mt-0.5 text-[0.86rem]" data-customer="true">
                        {row.name}
                      </p>
                      <p className="text-subtle mt-0.5 text-[0.82rem]">
                        <ScoreBadge score={row.score} source={row.score_source} />
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          ) : null}

          {/* --- overdue follow-ups ----------------------------------------- */}
          {seesLeads && dueSoon.length > 0 ? (
            <Panel className="overflow-hidden">
              <PanelHeader
                title="Overdue follow-ups"
                actions={
                  <Link href="/admin/leads/follow-ups?view=overdue" className="ad-btn ad-btn-ghost">
                    All
                  </Link>
                }
              />
              <ul>
                {dueSoon.map((task) => (
                  <li key={task.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <Link href={`/admin/leads/${task.lead_id}`} className="hover:bg-ad-hover block px-5 py-3">
                      <p className="text-heading text-[0.88rem] font-semibold">{task.title}</p>
                      <p className="text-subtle mt-0.5 text-[0.82rem]">
                        {task.ref_code} · <span data-customer="true">{task.lead_name}</span> ·{' '}
                        {formatDate(task.due_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {/* --- demand ------------------------------------------------------ */}
          <Panel className="overflow-hidden">
            <PanelHeader title="Most asked about" description="Last 90 days, by lead count." />
            {demand.length === 0 ? (
              <EmptyState
                title="Nothing to compare yet"
                hint="This fills in once leads name what they are interested in."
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

          {/* --- website content ---------------------------------------------- */}
          {content ? (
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
          ) : null}
        </div>
      </div>

      <p className="text-subtle mt-6 text-[0.8rem]">
        Figures come from the leads, follow-ups{content ? ', services, testimonials and FAQ' : ''} tables at the moment
        this page loaded. Dates are counted in Asia/Dhaka.
        {companyWide
          ? ' They count every lead in the business.'
          : ' They count only the leads your access allows you to open, so they are smaller than the business totals.'}
      </p>
    </>
  );
}
