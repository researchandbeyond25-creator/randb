import { RangeBar, RateValue } from '@/components/admin/kit/RangeBar';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { ReportTable, Share } from '@/components/admin/kit/ReportTable';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { leadScopeClause } from '@/lib/access/session';
import { demandBreakdown, managementOverview, REPORT_METRICS, stageBreakdown } from '@/lib/bi/report';
import { resolveRange } from '@/lib/bi/range';

export const dynamic = 'force-dynamic';

/**
 * GP-07.1 — lead performance.
 *
 * Lifecycle distribution, qualification coverage and what people are asking about, for the
 * selected range. Every row links back into the pipeline with the same range applied, so a
 * figure can always be checked against the leads behind it.
 */
export default async function LeadReportPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const identity = await requirePermission('reports.view');
  const range = resolveRange(await searchParams);
  const scope = leadScopeClause(identity, 'i', 1);

  const [overview, stages, demand] = await Promise.all([
    managementOverview(range, scope),
    stageBreakdown(range, scope),
    demandBreakdown(range, scope),
  ]);

  const widest = Math.max(1, ...stages.map((s) => s.n));

  return (
    <>
      <PageHeader
        title="Lead performance"
        description="Where the inquiries received in this range have got to, and what they were about."
        meta={<Pill tone="info">{overview.received.value} received</Pill>}
        actions={<LinkButton href={`/admin/leads?from=${range.from}&to=${range.to}`}>Open these leads</LinkButton>}
      />

      <RangeBar basePath="/admin/reports/leads" range={range} />

      {scope.sql !== 'TRUE' ? (
        <InlineMessage tone="info">
          Limited to the leads your role permits you to read.
        </InlineMessage>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel padded>
          <PanelHeader
            title="Current stage of this range's inquiries"
            description="A lead is counted in the stage it is in now, not the stage it was in when it arrived. The shares add to 100% of the inquiries received in the range."
          />
          {stages.length === 0 ? (
            <EmptyState title="No inquiries in this range" hint="Try a wider range." />
          ) : (
            <ol className="mt-4 space-y-3">
              {stages.map((stage) => (
                <li key={stage.stage}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{stage.label}</span>
                    <span className="text-[0.88rem]">
                      {stage.n}
                      {stage.share === null ? null : <span className="text-subtle"> · {stage.share}%</span>}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: 'var(--rb-ad-line)' }}>
                    <div
                      className="bg-signal h-full rounded-full"
                      style={{ width: `${Math.max(2, (stage.n / widest) * 100)}%` }}
                      aria-hidden="true"
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel padded>
          <PanelHeader
            title="Qualification"
            description="How much of this range's pipeline has been assessed, and how it turned out. Coverage is not quality: an unassessed lead is unknown, not bad."
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Assessed</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.assessment} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">
                {overview.leads.assessed} of {overview.leads.received} have a recorded score.
              </p>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Reached qualified</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.qualification} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.leads_qualified}</p>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Converted</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.conversion} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.leads_converted}</p>
            </div>
            <div>
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Responded to</p>
              <div className="mt-1.5">
                <RateValue value={overview.rates.response} empty="No inquiries in this range" />
              </div>
              <p className="text-subtle mt-1 text-[0.8rem]">{REPORT_METRICS.response_rate}</p>
            </div>
          </div>
          <div className="mt-4">
            <LinkButton href="/admin/leads/qualification">Qualification workspace</LinkButton>
          </div>
        </Panel>
      </div>

      <Panel padded className="mt-5">
        <PanelHeader
          title="What they asked about"
          description="From the interest recorded on the inquiry — the service, product or project the visitor was looking at. An inquiry with nothing recorded is shown as “Not recorded” rather than being spread across the others."
        />
        <div className="mt-4">
          <ReportTable
            caption="Demand by recorded interest"
            rows={demand}
            rowKey={(row) => `${row.kind}:${row.label}`}
            empty={{ title: 'No inquiries in this range', hint: 'Nothing to break down yet.' }}
            columns={[
              { key: 'label', header: 'Interest', cell: (row) => <span className="text-ink font-medium">{row.label}</span> },
              {
                key: 'kind',
                header: 'Kind',
                cell: (row) => <Pill tone={row.kind === 'unspecified' ? 'neutral' : 'info'}>{row.kind}</Pill>,
              },
              { key: 'received', header: 'Received', align: 'right', cell: (row) => row.received },
              { key: 'converted', header: 'Converted', align: 'right', cell: (row) => row.converted },
              { key: 'rate', header: 'Conversion', align: 'right', cell: (row) => <Share value={row.rate} /> },
            ]}
          />
        </div>
      </Panel>

      <Panel padded className="mt-5">
        <PanelHeader title="How these figures are defined" description="The denominator and the date basis for every number on this page." />
        <dl className="mt-3 space-y-2 text-[0.88rem]">
          {(
            [
              ['Inquiries received', REPORT_METRICS.leads_received],
              ['Reached qualified', REPORT_METRICS.leads_qualified],
              ['Converted', REPORT_METRICS.leads_converted],
              ['Assessment coverage', REPORT_METRICS.assessment_coverage],
              ['Response rate', REPORT_METRICS.response_rate],
            ] as const
          ).map(([label, definition]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className="text-muted">{definition}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </>
  );
}
