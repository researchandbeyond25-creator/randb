import { requirePermission } from '@/lib/access/guard';
import { ProvenancePill } from '@/components/admin/crm/pills';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import type { Provenance } from '@/lib/crm/attribution';
import { isPeriod, PERIODS, periodOf, rate, type PeriodValue } from '@/lib/crm/metrics';
import { acquisition } from '@/lib/analytics/metrics';

/**
 * GP-06.4 — acquisition.
 *
 * One attribution model, named on the page: **session touch**. A lead is counted against
 * the campaign of the session that submitted it. First touch is recorded per lead in
 * `lead_attribution` and shown on the lead itself; it is deliberately not added to these
 * figures, because summing two attribution models into one total is how a dashboard ends up
 * reporting more conversions than it had.
 *
 * Rows are sessions of consented visitors. A visitor who refused analytics has no session,
 * so this is not a traffic report for the whole site.
 */

type Query = { period?: string; source?: string };

export default async function AcquisitionPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const filter = (params.source ?? '').slice(0, 150).toLowerCase();

  const all = await acquisition(period);
  const rows = filter ? all.filter((row) => row.source.toLowerCase().includes(filter)) : all;
  const totals = rows.reduce(
    (sum, row) => ({ sessions: sum.sessions + row.sessions, leads: sum.leads + row.leads, converted: sum.converted + row.converted }),
    { sessions: 0, leads: 0, converted: 0 },
  );

  return (
    <>
      <PageHeader
        title="Acquisition"
        description={`Where tracked sessions came from. ${periodOf(period).label}.`}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing/acquisition?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Source, medium and campaign"
          description="Attribution model: the session that submitted. Leads are counted once, against that session only."
        />
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing measured in this period"
            hint="Sessions appear here once a visitor permits analytics. Leads are still counted on the CRM dashboard either way."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[0.88rem]">
              <thead>
                <tr className="text-subtle text-left" style={{ background: 'var(--rb-ad-head)' }}>
                  <th className="px-5 py-2.5 font-semibold">Source</th>
                  <th className="px-5 py-2.5 font-semibold">Medium</th>
                  <th className="px-5 py-2.5 font-semibold">Campaign</th>
                  <th className="px-5 py-2.5 font-semibold">How it was known</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Sessions</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Leads</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Converted</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Session to lead</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const conversion = rate(row.leads, row.sessions);
                  return (
                    <tr key={`${row.source}|${row.medium}|${row.campaign}|${row.referrer_host}`} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                      <td className="text-ink px-5 py-2.5">
                        {row.source}
                        {row.referrer_host ? <span className="text-subtle"> · {row.referrer_host}</span> : null}
                      </td>
                      <td className="px-5 py-2.5">{row.medium}</td>
                      <td className="px-5 py-2.5">{row.campaign}</td>
                      <td className="px-5 py-2.5">
                        <ProvenancePill provenance={row.provenance as Provenance} />
                      </td>
                      <td className="text-heading px-5 py-2.5 text-right font-semibold">{row.sessions}</td>
                      <td className="text-heading px-5 py-2.5 text-right font-semibold">{row.leads}</td>
                      <td className="px-5 py-2.5 text-right">{row.converted}</td>
                      <td className="px-5 py-2.5 text-right">{conversion === null ? '—' : `${conversion}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: '2px solid var(--rb-ad-line)' }}>
                  <td className="text-subtle px-5 py-2.5" colSpan={4}>
                    Total across the rows above
                  </td>
                  <td className="text-heading px-5 py-2.5 text-right font-semibold">{totals.sessions}</td>
                  <td className="text-heading px-5 py-2.5 text-right font-semibold">{totals.leads}</td>
                  <td className="px-5 py-2.5 text-right">{totals.converted}</td>
                  <td className="px-5 py-2.5 text-right">
                    {rate(totals.leads, totals.sessions) === null ? '—' : `${rate(totals.leads, totals.sessions)}%`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        &ldquo;(not set)&rdquo; means the session arrived without that parameter. It is not the same as direct
        traffic: the &ldquo;how it was known&rdquo; column says what was actually observed, and
        &ldquo;unknown&rdquo; is never reported as direct.
      </InlineMessage>
    </>
  );
}
