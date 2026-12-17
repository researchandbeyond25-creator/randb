import { requirePermission } from '@/lib/access/guard';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { isPeriod, PERIODS, periodOf, rate, type PeriodValue } from '@/lib/crm/metrics';
import { landingPerformance } from '@/lib/analytics/metrics';

/**
 * GP-06.4 — landing-page performance.
 *
 * A report over the pages that already exist in the CMS, not a campaign landing-page builder:
 * GP-06 explicitly excludes one. "Landing path" is the first path of a tracked session, so a
 * page a visitor reached later in the same session is counted in page views but not in sessions.
 */

export default async function LandingPagesPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const rows = await landingPerformance(period);

  return (
    <>
      <PageHeader
        title="Landing pages"
        description={`Entry pages of tracked sessions. ${periodOf(period).label}.`}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing/landing-pages?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Entry pages"
          description="Sessions counts the visits that began on the page. Page views counts every view of it, including later in a session."
        />
        {rows.length === 0 ? (
          <EmptyState
            title="No tracked entries in this period"
            hint="Entry paths are recorded only for visitors who permitted analytics."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[0.88rem]">
              <thead>
                <tr className="text-subtle text-left" style={{ background: 'var(--rb-ad-head)' }}>
                  <th className="px-5 py-2.5 font-semibold">Path</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Sessions started</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Page views</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Leads</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Session to lead</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const conversion = rate(row.leads, row.sessions);
                  return (
                    <tr key={row.landing_path} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                      <td className="text-ink px-5 py-2.5 font-mono text-[0.82rem]">
                        {row.landing_path || '(not recorded)'}
                      </td>
                      <td className="text-heading px-5 py-2.5 text-right font-semibold">{row.sessions}</td>
                      <td className="px-5 py-2.5 text-right">{row.page_views}</td>
                      <td className="text-heading px-5 py-2.5 text-right font-semibold">{row.leads}</td>
                      <td className="px-5 py-2.5 text-right">{conversion === null ? '—' : `${conversion}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        Paths are stored without their query string, so two visits to the same page from different
        campaigns share a row here. Use Acquisition to separate them by campaign. Editing these
        pages stays in Website content; this batch adds no landing-page builder.
      </InlineMessage>
    </>
  );
}
