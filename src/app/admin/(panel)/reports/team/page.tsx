import { RangeBar } from '@/components/admin/kit/RangeBar';
import { ReportTable, Share } from '@/components/admin/kit/ReportTable';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { leadScopeClause } from '@/lib/access/session';
import { managementOverview, ownerPerformance } from '@/lib/bi/report';
import { resolveRange } from '@/lib/bi/range';

export const dynamic = 'force-dynamic';

/**
 * GP-07.1 — team workload.
 *
 * Who is carrying what. Two kinds of figure sit in one table because that is how the work
 * is read, and the header of each column says which kind it is: received and converted are
 * cohort figures for the selected range, while open and overdue are counts as of now.
 *
 * It is deliberately not a league table. Conversion depends on what arrived as much as on
 * who worked it, so the rows are ordered by volume received and the page says outright
 * that the conversion column is not a performance score.
 */
export default async function TeamReportPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const identity = await requirePermission('reports.view');
  const range = resolveRange(await searchParams);
  const scope = leadScopeClause(identity, 'i', 1);

  const [overview, owners] = await Promise.all([
    managementOverview(range, scope),
    ownerPerformance(range, scope),
  ]);

  const assigned = owners.filter((row) => row.id !== null);
  const unassigned = owners.find((row) => row.id === null);
  const openNow = owners.reduce((sum, row) => sum + row.open_now, 0);
  const overdueNow = assigned.reduce((sum, row) => sum + row.overdue_now, 0);

  return (
    <>
      <PageHeader
        title="Team workload"
        description="Lead ownership, open work and overdue follow-ups, by the administrator the lead is assigned to."
        meta={
          <>
            <Pill tone="info">{openNow} open now</Pill>
            <Pill tone={overdueNow > 0 ? 'warning' : 'neutral'}>{overdueNow} overdue</Pill>
          </>
        }
      />

      <RangeBar basePath="/admin/reports/team" range={range} />

      {scope.sql !== 'TRUE' ? (
        <InlineMessage tone="info">
          Limited to the leads your role permits you to read, so these totals are not the whole team&rsquo;s workload.
        </InlineMessage>
      ) : null}

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">People holding leads</p>
          <p className="font-display text-heading mt-2 text-[1.9rem] leading-none font-semibold">{assigned.length}</p>
          <p className="text-subtle mt-2 text-[0.8rem]">
            Administrators with at least one inquiry in this range. An administrator with none does not appear.
          </p>
        </Panel>
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Unassigned in range</p>
          <p className="font-display text-heading mt-2 text-[1.9rem] leading-none font-semibold">
            {unassigned?.received ?? 0}
          </p>
          <p className="text-subtle mt-2 text-[0.8rem]">
            Inquiries that arrived with nobody accountable for the next step.
          </p>
        </Panel>
        <Panel padded>
          <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Follow-ups completed</p>
          <p className="font-display text-heading mt-2 text-[1.9rem] leading-none font-semibold">
            {overview.followUpsCompleted.value}
          </p>
          <p className="text-subtle mt-2 text-[0.8rem]">
            Follow-up tasks marked completed inside the range, whenever they were created.
          </p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="By lead owner"
            description="Received and converted count the inquiries that arrived in the selected range. Open and overdue are counts as of right now, across all ranges, because a workload is a present fact and not a historical one."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Lead ownership and workload"
            rows={owners}
            rowKey={(row) => String(row.id ?? 'unassigned')}
            empty={{ title: 'No inquiries in this range', hint: 'Nothing to distribute across owners yet.' }}
            columns={[
              {
                key: 'name',
                header: 'Owner',
                cell: (row) =>
                  row.id === null ? (
                    <span className="text-muted italic">Unassigned</span>
                  ) : (
                    <span className="text-ink font-medium">{row.name}</span>
                  ),
              },
              { key: 'received', header: 'Received in range', align: 'right', cell: (row) => row.received },
              { key: 'converted', header: 'Converted', align: 'right', cell: (row) => row.converted },
              {
                key: 'conversion',
                header: 'Conversion',
                align: 'right',
                cell: (row) => <Share value={row.conversion_rate} />,
              },
              { key: 'open_now', header: 'Open now', align: 'right', cell: (row) => row.open_now },
              {
                key: 'overdue_now',
                header: 'Overdue now',
                align: 'right',
                cell: (row) =>
                  row.overdue_now > 0 ? <Pill tone="warning">{row.overdue_now}</Pill> : <span>0</span>,
              },
            ]}
          />
        </div>
      </Panel>

      <Panel padded className="mt-5">
        <PanelHeader
          title="How to read this"
          description="So the table is not mistaken for something it is not."
        />
        <ul className="text-muted mt-3 space-y-2 text-[0.88rem] leading-relaxed">
          <li>
            <strong className="text-ink">Conversion is not a score.</strong> A lead that arrived qualified converts more
            readily than one that arrived cold, and the table does not know the difference. Use it to find where work is
            stuck, not to rank people.
          </li>
          <li>
            <strong className="text-ink">Ownership can change.</strong> A lead is counted against whoever holds it now,
            not whoever held it when it arrived, so a reassignment moves historic rows.
          </li>
          <li>
            <strong className="text-ink">Overdue uses Asia/Dhaka.</strong> A follow-up is overdue once its due time has
            passed in business time.
          </li>
          <li>
            <strong className="text-ink">No working hours are recorded.</strong> This system holds no timesheets, so
            nothing here measures effort, response time or availability.
          </li>
        </ul>
      </Panel>
    </>
  );
}
