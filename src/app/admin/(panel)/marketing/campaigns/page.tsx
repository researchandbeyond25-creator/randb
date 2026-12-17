import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import {
  COMPANY_WIDE_METRICS,
  campaignPerformance,
  isPeriod,
  METRIC_DEFINITIONS,
  PERIODS,
  periodOf,
  rate,
  snapshot,
  trend,
  type PeriodValue,
} from '@/lib/crm/metrics';

/**
 * GP-05 — campaign performance, to the extent lead-level data supports it.
 *
 * That qualification is the whole design of this page. Every row counts leads carrying a
 * campaign link, grouped by the campaign, source and medium that link named, and follows
 * each group through to qualified, converted and lost. That is a real measurement, taken
 * from this website's own records.
 *
 * What is deliberately absent, and named as absent rather than left as an empty column:
 * spend, impressions, clicks, click-through rate, cost per lead, cost per acquisition,
 * return on ad spend and revenue. This website is connected to no advertising account and
 * holds no financial records, so each of those would be a fabrication. They arrive when
 * the advertising integrations do.
 *
 * Only campaign-provenance leads are counted here — ones where the website actually saw
 * the campaign parameters. A source an administrator typed in afterwards is real
 * information, but it is not a measurement of a campaign, so it is reported on the
 * attribution page and kept out of these rows.
 */

type Query = { period?: string };

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const chosen = periodOf(period);

  // GP-08.1 — company-wide, and deliberately so: `marketing.view` is itself the grant for
  // business-wide acquisition reporting (its registry description says as much), and
  // campaign totals narrowed to one operator's assigned leads would be a misleading
  // marketing report rather than a safer one. Said out loud at the call site instead of
  // being the silent default.
  const [rows, counts, series] = await Promise.all([
    campaignPerformance(period, COMPANY_WIDE_METRICS),
    snapshot(period, COMPANY_WIDE_METRICS),
    trend(period, COMPANY_WIDE_METRICS),
  ]);

  const campaignLeads = rows.reduce((sum, row) => sum + row.leads, 0);
  const campaignConverted = rows.reduce((sum, row) => sum + row.converted, 0);
  const peak = series.reduce((max, point) => Math.max(max, point.leads), 0);

  const qualificationRate = rate(counts.period_qualified, counts.period_leads);
  const conversionRate = rate(counts.period_converted, counts.period_leads);
  const responseRate = rate(counts.period_contacted, counts.period_leads);

  return (
    <>
      <PageHeader
        title="Campaign performance"
        description="Leads produced by campaign links, followed through the pipeline."
        actions={<LinkButton href="/admin/marketing/attribution">Lead attribution</LinkButton>}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing/campaigns?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      {/* --- cohort rates --------------------------------------------------- */}
      <section aria-labelledby="cohort-heading">
        <h2 id="cohort-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Leads received in the {chosen.label.toLowerCase()}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="New leads"
            value={counts.period_leads}
            hint={METRIC_DEFINITIONS.new_leads}
            compare={
              chosen.days === null
                ? undefined
                : counts.prev_period_leads === 0
                  ? 'None in the period before'
                  : `${counts.prev_period_leads} in the period before (${counts.period_leads - counts.prev_period_leads >= 0 ? '+' : ''}${counts.period_leads - counts.prev_period_leads})`
            }
            href="/admin/leads"
          />
          <MetricCard
            label="Replied to"
            value={responseRate === null ? null : `${responseRate}%`}
            unavailableReason="No leads arrived in this period, so there is no share to report. That is not the same as 0%."
            hint={METRIC_DEFINITIONS.response}
          />
          <MetricCard
            label="Reached qualified"
            value={qualificationRate === null ? null : `${qualificationRate}%`}
            unavailableReason="No leads arrived in this period, so there is nothing to divide by."
            hint={METRIC_DEFINITIONS.qualification_rate}
          />
          <MetricCard
            label="Converted"
            value={conversionRate === null ? null : `${conversionRate}%`}
            unavailableReason="No leads arrived in this period, so there is nothing to divide by."
            hint={METRIC_DEFINITIONS.conversion_rate}
          />
        </div>
        <p className="text-subtle mt-2.5 text-[0.8rem]">
          These four are cohort figures about the same set of leads — those received in the period. A recent cohort has
          had less time to convert than an older one, so the conversion figure is still moving.
        </p>
      </section>

      {/* --- what cannot be reported ---------------------------------------- */}
      <section aria-labelledby="absent-heading" className="mt-6">
        <h2 id="absent-heading" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Not available from this website
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Impressions and clicks"
            value={null}
            unavailableReason="These exist only inside an advertising account. This website is not connected to one and records nothing before the visit."
          />
          <MetricCard
            label="Advertising spend"
            value={null}
            unavailableReason="No campaign budget or billing data is stored anywhere in this system."
          />
          <MetricCard
            label="Cost per lead"
            value={null}
            unavailableReason="Needs spend, which is not recorded. Lead counts alone cannot produce a cost."
          />
          <MetricCard
            label="Return on ad spend"
            value={null}
            unavailableReason="Needs both spend and revenue. Neither is recorded, and a converted lead here is a business outcome, not a payment."
          />
        </div>
      </section>

      {/* --- per campaign ---------------------------------------------------- */}
      <Panel className="mt-6 overflow-hidden">
        <PanelHeader
          title="By campaign"
          description={`Leads whose arrival carried campaign parameters. ${chosen.label}.`}
          actions={
            <span className="text-subtle text-[0.82rem]">
              {campaignLeads} lead{campaignLeads === 1 ? '' : 's'}
              {campaignConverted > 0 ? ` · ${campaignConverted} converted` : ''}
            </span>
          }
        />
        {rows.length === 0 ? (
          <EmptyState
            title="No campaign leads in this period"
            hint="A lead appears here when somebody arrives on a link carrying utm_campaign and then submits the form. Add those parameters to the links you publish."
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">Leads by campaign</caption>
                <thead>
                  <tr>
                    <th scope="col" className="ad-th">Campaign</th>
                    <th scope="col" className="ad-th">Source</th>
                    <th scope="col" className="ad-th">Medium</th>
                    <th scope="col" className="ad-th">Leads</th>
                    <th scope="col" className="ad-th">Qualified</th>
                    <th scope="col" className="ad-th">Converted</th>
                    <th scope="col" className="ad-th">Lost</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.utm_campaign}-${row.utm_source}-${row.utm_medium}`} className="ad-row">
                      <td className="ad-td">
                        <Link
                          href={`/admin/leads?campaign=${encodeURIComponent(row.utm_campaign)}`}
                          className="text-heading font-semibold hover:underline"
                        >
                          {row.utm_campaign}
                        </Link>
                      </td>
                      <td className="ad-td">{row.utm_source || '—'}</td>
                      <td className="ad-td">{row.utm_medium || '—'}</td>
                      <td className="ad-td font-semibold">{row.leads}</td>
                      <td className="ad-td">{row.qualified}</td>
                      <td className="ad-td">{row.converted}</td>
                      <td className="ad-td">{row.lost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden">
              {rows.map((row) => (
                <li
                  key={`${row.utm_campaign}-${row.utm_source}-${row.utm_medium}`}
                  className="px-5 py-3.5"
                  style={{ borderTop: '1px solid var(--rb-ad-line)' }}
                >
                  <Link
                    href={`/admin/leads?campaign=${encodeURIComponent(row.utm_campaign)}`}
                    className="text-heading font-semibold hover:underline"
                  >
                    {row.utm_campaign}
                  </Link>
                  <p className="text-muted mt-0.5 text-[0.84rem]">
                    {row.utm_source || 'no source'} / {row.utm_medium || 'no medium'}
                  </p>
                  <p className="text-subtle mt-1 text-[0.84rem]">
                    {row.leads} leads · {row.qualified} qualified · {row.converted} converted · {row.lost} lost
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {/* --- trend ------------------------------------------------------------ */}
      <Panel className="mt-5 overflow-hidden">
        <PanelHeader
          title="Leads over time"
          description="All leads, campaign or not, bucketed in Asia/Dhaka. Quiet buckets are shown at zero rather than skipped."
        />
        {series.length === 0 ? (
          <EmptyState title="Nothing to plot yet" hint="This fills in as leads arrive." />
        ) : (
          // A plain bar list, not a chart library: it reads correctly at any width, needs
          // no JavaScript, and a screen reader gets the numbers rather than an SVG.
          <ul className="flex items-end gap-1 overflow-x-auto px-5 py-5" style={{ minHeight: '7rem' }}>
            {series.map((point) => (
              <li key={point.bucket} className="flex min-w-[1.5rem] flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-subtle text-[0.7rem]">{point.leads || ''}</span>
                <span
                  className="w-full rounded-sm"
                  style={{
                    height: `${peak ? Math.max(2, Math.round((point.leads / peak) * 64)) : 2}px`,
                    background: point.leads ? 'var(--rb-accent)' : 'var(--rb-ad-line)',
                  }}
                  title={`${point.bucket}: ${point.leads} lead${point.leads === 1 ? '' : 's'}, ${point.converted} converted`}
                />
                <span className="text-subtle text-[0.62rem] whitespace-nowrap">{point.bucket.slice(5)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        Only leads the website actually saw arrive on a campaign link are counted in the campaign table. A source an
        administrator recorded afterwards is kept on the lead and reported under attribution, but it is not a
        measurement of a campaign and is not mixed into these rows.
      </InlineMessage>
    </>
  );
}
