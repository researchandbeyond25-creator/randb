import { MetricCard } from '@/components/admin/kit/MetricCard';
import { ChangeNote, RangeBar, RateValue } from '@/components/admin/kit/RangeBar';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { leadScopeClause } from '@/lib/access/session';
import { managementOverview, operationsWarnings, REPORT_METRICS, trendSeries } from '@/lib/bi/report';
import { resolveRange } from '@/lib/bi/range';

export const dynamic = 'force-dynamic';

/**
 * GP-07.1 — the management overview.
 *
 * This is the reporting entry point, and it is built on the GP-05 CRM metrics and the
 * GP-06 marketing metrics rather than on a second set of definitions. Every figure here
 * carries the definition it was computed from, because a number without its denominator is
 * a number two people will read differently.
 *
 * What this page deliberately does not show: revenue, profit, advertising spend, return on
 * ad spend, cost per acquisition and customer lifetime value. None of them exists in this
 * database. The honest absence is stated on the page rather than filled with an estimate.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const identity = await requirePermission('reports.view');
  const range = resolveRange(await searchParams);
  const scope = leadScopeClause(identity, 'i', 1);

  const [overview, warnings, trend] = await Promise.all([
    managementOverview(range, scope),
    operationsWarnings(),
    trendSeries(range, scope),
  ]);

  const scoped = scope.sql !== 'TRUE';
  const peak = Math.max(1, ...trend.points.map((p) => p.received));

  return (
    <>
      <PageHeader
        title="Management overview"
        description="Everything this website actually records about demand, the pipeline and the work, for one date range."
        meta={
          <>
            <Pill tone="info">{overview.range.days} days</Pill>
            {scoped ? <Pill tone="warning">Limited to the leads you can see</Pill> : null}
          </>
        }
        actions={<LinkButton href="/admin/leads">Open the pipeline</LinkButton>}
      />

      <RangeBar basePath="/admin/reports" range={range} />

      {scoped ? (
        <InlineMessage tone="info">
          Your role limits which leads you may read, so every lead figure on this page counts only those. It is not a
          company-wide total.
        </InlineMessage>
      ) : null}

      <section aria-label="Demand" className="mb-6">
        <h2 className="text-heading mb-3 text-[1.05rem] font-semibold">Demand in this range</h2>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Inquiries received"
            value={overview.received.value}
            hint={REPORT_METRICS.leads_received}
            compare={`${overview.received.previous} in the previous ${range.days === 1 ? 'day' : `${range.days} days`}`}
            href={`/admin/leads?from=${range.from}&to=${range.to}`}
          />
          <MetricCard
            label="Reached qualified"
            value={overview.qualified.value}
            hint={REPORT_METRICS.leads_qualified}
            compare={`${overview.qualified.previous} previously`}
          />
          <MetricCard
            label="Converted"
            value={overview.converted.value}
            hint={REPORT_METRICS.leads_converted}
            compare={`${overview.converted.previous} previously`}
          />
          <MetricCard
            label="Lost or disqualified"
            value={overview.leads.lost + overview.leads.disqualified}
            hint={`${REPORT_METRICS.leads_lost} ${REPORT_METRICS.leads_disqualified}`}
            compare={`${overview.previousLeads.lost + overview.previousLeads.disqualified} previously`}
          />
        </div>
      </section>

      <section aria-label="Cohort rates" className="mb-6">
        <Panel padded>
          <PanelHeader
            title="Cohort rates for this range"
            description="Each rate divides an outcome by the inquiries received in the range. They are still moving: a lead that arrived yesterday has had one day to convert."
          />
          <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Response</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.response} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.response_rate}</p>
              <div className="mt-1">
                <ChangeNote
                  change={
                    overview.previousRates.response === null || overview.rates.response === null
                      ? null
                      : Math.round((overview.rates.response - overview.previousRates.response) * 10) / 10
                  }
                  previous={overview.previousRates.response ?? 0}
                  unit="%"
                />
              </div>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Qualification</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.qualification} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.qualification_rate}</p>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Conversion</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.conversion} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.conversion_rate}</p>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Assessment coverage</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.assessment} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.assessment_coverage}</p>
            </div>
          </div>
        </Panel>
      </section>

      <section aria-label="Right now" className="mb-6">
        <h2 className="text-heading mb-3 text-[1.05rem] font-semibold">Right now</h2>
        <p className="text-muted mb-3 text-[0.9rem]">
          Snapshots of the present. These ignore the date range entirely.
        </p>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Active opportunities" value={overview.snapshot.active} hint={REPORT_METRICS.active_now} href="/admin/leads/pipeline" />
          <MetricCard label="Unassigned" value={overview.snapshot.unassigned} hint={REPORT_METRICS.unassigned_now} href="/admin/leads" />
          <MetricCard label="Follow-ups due" value={overview.snapshot.follow_ups_due} hint={REPORT_METRICS.follow_ups_due} href="/admin/leads/follow-ups" />
          <MetricCard label="Overdue" value={overview.snapshot.follow_ups_overdue} hint={REPORT_METRICS.follow_ups_overdue} href="/admin/leads/follow-ups" />
        </div>
      </section>

      <section aria-label="Trend" className="mb-6">
        <Panel padded>
          <PanelHeader
            title={`Inquiries by ${trend.bucket}`}
            description={`Bucketed in Asia/Dhaka ${trend.bucket}s. A range longer than 92 days is drawn in months so the chart stays readable.`}
          />
          {trend.points.length === 0 ? (
            <EmptyState title="No inquiries in this range" hint="Widen the range, or check a period when the website was live." />
          ) : (
            <ol className="mt-4 space-y-2">
              {trend.points.map((point) => (
                <li key={point.bucket} className="flex items-center gap-3">
                  <span className="text-subtle w-24 shrink-0 font-mono text-[0.78rem]">{point.bucket}</span>
                  <span className="flex h-5 min-w-0 flex-1 items-center">
                    <span
                      className="h-2.5 rounded-full bg-signal"
                      style={{ width: `${Math.max(2, (point.received / peak) * 100)}%` }}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="w-28 shrink-0 text-right text-[0.82rem]">
                    {point.received} received
                    {point.converted > 0 ? <span className="text-subtle"> · {point.converted} won</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel padded>
          <PanelHeader
            title="Tracked traffic and attribution"
            description="Sessions cover only visitors who permitted analytics. Inquiries exist whether or not a visitor was tracked, so these two columns do not have the same coverage."
          />
          <dl className="mt-4 space-y-3 text-[0.92rem]">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Sessions in range</dt>
              <dd className="flex items-center gap-2">
                <strong>{overview.sessions.value}</strong>
                <ChangeNote change={overview.sessions.change} previous={overview.sessions.previous} />
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Inquiries linked to a tracked visitor</dt>
              <dd>
                <strong>{overview.attributedLeads}</strong>
                <span className="text-subtle"> of {overview.received.value}</span>
              </dd>
            </div>
          </dl>
          <p className="text-subtle mt-3 text-[0.8rem]">{REPORT_METRICS.attributed_leads}</p>
          <div className="mt-4">
            <LinkButton href="/admin/reports/acquisition">Acquisition detail</LinkButton>
          </div>
        </Panel>

        <Panel padded>
          <PanelHeader
            title="Communication in range"
            description="What this system did, separated from what somebody recorded having done."
          />
          <dl className="mt-4 space-y-3 text-[0.92rem]">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Accepted by an SMTP server</dt>
              <dd>
                <strong>{overview.communications.accepted}</strong>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Failed at the transport</dt>
              <dd>
                <strong>{overview.communications.failed}</strong>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Logged manually</dt>
              <dd>
                <strong>{overview.communications.logged}</strong>
              </dd>
            </div>
          </dl>
          <p className="text-subtle mt-3 text-[0.8rem]">
            Acceptance by a mail server is not delivery to an inbox. This system cannot observe an inbox and does not
            claim to.
          </p>
          <div className="mt-4">
            <LinkButton href="/admin/communication">Communication centre</LinkButton>
          </div>
        </Panel>
      </div>

      <section aria-label="Operational warnings" className="mt-5">
        <Panel padded>
          <PanelHeader
            title="Operational warnings"
            description="Computed from the current state of this installation. Each one links to the screen where it is fixed."
          />
          {warnings.length === 0 ? (
            <EmptyState title="Nothing needs attention" hint="No unowned leads, no overdue follow-ups, no communication failures and no account without a role." />
          ) : (
            <ul className="mt-4 space-y-2.5">
              {warnings.map((warning) => (
                <li key={warning.key} className="ad-card flex flex-wrap items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={warning.severity === 'critical' ? 'danger' : warning.severity === 'warning' ? 'warning' : 'info'}>
                        {warning.severity}
                      </Pill>
                      <span className="font-semibold">{warning.title}</span>
                    </div>
                    <p className="text-muted mt-1 text-[0.88rem]">{warning.detail}</p>
                  </div>
                  {warning.href ? <LinkButton href={warning.href}>Open</LinkButton> : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>

      <section aria-label="Not recorded" className="mt-5">
        <Panel padded>
          <PanelHeader
            title="Figures this system does not hold"
            description="Stated rather than estimated, so nobody plans against a number that was invented here."
          />
          <ul className="text-muted mt-3 grid gap-1.5 text-[0.9rem] sm:grid-cols-2">
            <li>Revenue, invoices and payments — no financial record exists in this database.</li>
            <li>Advertising spend, ROAS and cost per acquisition — no advertising account is connected.</li>
            <li>Customer lifetime value — requires repeat-business records this system does not keep.</li>
            <li>Total website traffic — only consented sessions are recorded, by design.</li>
          </ul>
        </Panel>
      </section>
    </>
  );
}
