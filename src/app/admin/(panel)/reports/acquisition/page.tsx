import { ChangeNote, RangeBar } from '@/components/admin/kit/RangeBar';
import { ReportTable, Share } from '@/components/admin/kit/ReportTable';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { leadScopeClause } from '@/lib/access/session';
import { acquisitionReport, managementOverview, REPORT_METRICS } from '@/lib/bi/report';
import { resolveRange } from '@/lib/bi/range';
import { landingPerformance } from '@/lib/analytics/metrics';

export const dynamic = 'force-dynamic';

/**
 * GP-07.1 — acquisition to lead.
 *
 * The one honesty problem this page has to solve: sessions are recorded only for visitors
 * who permitted analytics, while inquiries are recorded for everybody. Dividing one by the
 * other gives a rate whose numerator has wider coverage than its denominator, which is
 * stated at the top rather than hidden behind a tidy percentage.
 *
 * It is still worth reporting, because the *comparison between rows* is sound — the same
 * bias applies to every campaign — and because an owner needs to know which campaign
 * produced inquiries at all. What it is not is a measurement of real traffic.
 */
export default async function AcquisitionReportPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const identity = await requirePermission('reports.view');
  const range = resolveRange(await searchParams);
  const scope = leadScopeClause(identity, 'i', 1);

  const [overview, rows, landing] = await Promise.all([
    managementOverview(range, scope),
    acquisitionReport(range, scope),
    // The GP-06 landing-page query is relative-period based; it is reused as-is for the
    // landing table rather than being rewritten, and its own window is stated below.
    landingPerformance('30d', 20),
  ]);

  const untracked = Math.max(0, overview.received.value - overview.attributedLeads);

  return (
    <>
      <PageHeader
        title="Acquisition and demand"
        description="Where the inquiries in this range came from, beside the sessions recorded for the same dates."
        meta={
          <>
            <Pill tone="info">{overview.sessions.value} sessions</Pill>
            <Pill tone="info">{overview.received.value} inquiries</Pill>
          </>
        }
        actions={<LinkButton href="/admin/marketing/acquisition">Marketing view</LinkButton>}
      />

      <RangeBar basePath="/admin/reports/acquisition" range={range} />

      <InlineMessage tone="warning">
        Sessions count only visitors who permitted analytics. Inquiries count everybody. A session-to-lead rate
        therefore divides a complete figure by a partial one — compare the rows with each other, and do not read any
        single rate as a true conversion rate.
      </InlineMessage>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Sessions in range</p>
          <p className="font-display text-heading mt-2 text-[1.9rem] leading-none font-semibold">
            {overview.sessions.value}
          </p>
          <div className="mt-1.5">
            <ChangeNote change={overview.sessions.change} previous={overview.sessions.previous} />
          </div>
          <p className="text-subtle mt-2 text-[0.8rem]">{REPORT_METRICS.tracked_sessions}</p>
        </Panel>
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Attributed inquiries</p>
          <p className="font-display text-heading mt-2 text-[1.9rem] leading-none font-semibold">
            {overview.attributedLeads}
          </p>
          <p className="text-subtle mt-2 text-[0.8rem]">
            Linked to a tracked visitor. {untracked} arrived without one, which is normal for a visitor who refused
            analytics or came straight to the site.
          </p>
        </Panel>
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Advertising spend</p>
          <p className="text-subtle mt-2 text-[0.95rem]">Not recorded</p>
          <p className="text-subtle mt-2 text-[0.8rem]">
            No advertising account is connected and no spend, click or impression figure exists in this database. Cost
            per lead and return on ad spend cannot be computed and are not shown.
          </p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="Source, medium and campaign"
            description="Sessions are counted by session start date; inquiries by arrival date. Both are Asia/Dhaka days inside the selected range. A row with sessions and no inquiries had traffic that did not enquire; a row with inquiries and no sessions arrived without a tracked session."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Acquisition by source, medium and campaign"
            rows={rows}
            rowKey={(row) => `${row.source}|${row.medium}|${row.campaign}`}
            empty={{
              title: 'Nothing recorded in this range',
              hint: 'Sessions need a visitor who permitted analytics; inquiries need a submitted form.',
            }}
            columns={[
              { key: 'source', header: 'Source', cell: (row) => <span className="text-ink font-medium">{row.source}</span> },
              { key: 'medium', header: 'Medium', cell: (row) => row.medium },
              { key: 'campaign', header: 'Campaign', cell: (row) => row.campaign },
              { key: 'sessions', header: 'Sessions', align: 'right', cell: (row) => row.sessions },
              { key: 'leads', header: 'Inquiries', align: 'right', cell: (row) => row.leads },
              { key: 'converted', header: 'Converted', align: 'right', cell: (row) => row.converted },
              {
                key: 'lead_rate',
                header: 'Session to inquiry',
                align: 'right',
                cell: (row) => <Share value={row.lead_rate} />,
              },
            ]}
          />
        </div>
      </Panel>

      <Panel className="mt-5 overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="Landing pages"
            description="The first page of a tracked session. This table uses the marketing module's own 30-day window rather than the range above, and says so rather than appearing to follow it."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Landing pages, last 30 days"
            rows={landing}
            rowKey={(row) => row.landing_path}
            empty={{ title: 'No landing pages recorded', hint: 'A landing page is recorded when a consented visitor starts a session.' }}
            columns={[
              { key: 'path', header: 'Path', cell: (row) => <span className="font-mono text-[0.82rem]">{row.landing_path}</span> },
              { key: 'sessions', header: 'Sessions', align: 'right', cell: (row) => row.sessions },
              { key: 'views', header: 'Page views', align: 'right', cell: (row) => row.page_views },
              { key: 'leads', header: 'Inquiries', align: 'right', cell: (row) => row.leads },
            ]}
          />
        </div>
      </Panel>
    </>
  );
}
