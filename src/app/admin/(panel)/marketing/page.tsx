import { requirePermission } from '@/lib/access/guard';
import { FilterBar } from '@/components/admin/kit/controls';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { isPeriod, PERIODS, periodOf, rate, type PeriodValue } from '@/lib/crm/metrics';
import { MARKETING_METRICS, marketingOverview, trackingCoverage } from '@/lib/analytics/metrics';
import { listIntegrations } from '@/lib/marketing/registry';

/**
 * GP-06.4 — marketing overview.
 *
 * The population this page counts is **visitors who permitted analytics**, and every label
 * says so. There is no total-visitor figure here and no estimate of one: a visitor who
 * refused has no row in any of these tables, which is the point of the permission, and a
 * dashboard that quietly filled the gap would be reporting a guess as a measurement.
 *
 * Spend, clicks, impressions, cost per lead and return on ad spend appear as "not
 * connected" rather than as zero. No advertising account is connected to this system.
 */

type Query = { period?: string };

export default async function MarketingOverviewPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const label = periodOf(period).label.toLowerCase();

  const [overview, coverage, integrations] = await Promise.all([
    marketingOverview(period),
    trackingCoverage(),
    listIntegrations(),
  ]);

  const live = integrations.filter((item) => item.mode === 'live');
  const sessionToLead = rate(overview.trackedLeads, overview.trackedSessions);
  const visitorToLead = rate(overview.trackedLeads, overview.trackedVisitors);

  const noTracking = overview.trackedSessions === 0 && overview.trackedVisitors === 0;

  return (
    <>
      <PageHeader
        title="Marketing overview"
        description="Measured from visitors who permitted analytics. Not a count of everyone who visited."
        actions={<LinkButton href="/admin/marketing/acquisition">Acquisition</LinkButton>}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      {noTracking && (
        <InlineMessage tone="info" className="mb-5">
          Nothing has been measured in this period. That is the expected state until a visitor permits analytics —
          the measurement starts switched off and stays off without permission.
        </InlineMessage>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tracked visitors" value={overview.trackedVisitors} hint={MARKETING_METRICS.tracked_visitors} />
        <MetricCard label="Tracked sessions" value={overview.trackedSessions} hint={MARKETING_METRICS.tracked_sessions} />
        <MetricCard label="Page views" value={overview.pageViews} hint={MARKETING_METRICS.page_views} />
        <MetricCard label="Call-to-action clicks" value={overview.ctaClicks} hint={MARKETING_METRICS.cta_clicks} />

        <MetricCard label="Form starts" value={overview.formStarts} hint={MARKETING_METRICS.form_starts} />
        <MetricCard
          label="Submission attempts"
          value={overview.submitAttempts}
          hint={MARKETING_METRICS.submit_attempts}
        />
        <MetricCard label={`Leads received`} value={overview.leads} compare={`in the ${label}`} hint={MARKETING_METRICS.leads} />
        <MetricCard
          label="Qualified"
          value={overview.qualified}
          compare={`of ${overview.leads} leads in the period`}
          hint={MARKETING_METRICS.qualified}
        />

        <MetricCard label="Converted" value={overview.converted} hint={MARKETING_METRICS.converted} />
        <MetricCard
          label="Tracked leads"
          value={overview.trackedLeads}
          compare={`${overview.untrackedLeads} untracked`}
          hint={MARKETING_METRICS.tracked_leads}
        />
        <MetricCard
          label="Session to lead"
          value={sessionToLead === null ? null : `${sessionToLead}%`}
          unavailableReason={sessionToLead === null ? 'No tracked sessions in this period, so there is no denominator.' : undefined}
          hint={MARKETING_METRICS.session_to_lead}
        />
        <MetricCard
          label="Visitor to lead"
          value={visitorToLead === null ? null : `${visitorToLead}%`}
          unavailableReason={visitorToLead === null ? 'No tracked visitors in this period, so there is no denominator.' : undefined}
          hint={MARKETING_METRICS.visitor_to_lead}
        />
      </div>

      {/* --- what this system cannot measure ------------------------------ */}
      <Panel className="mb-6 overflow-hidden">
        <PanelHeader
          title="Not measured by this system"
          description="Shown so the absence is explicit rather than looking like a zero."
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="All website visitors"
            value={null}
            unavailableReason="Only visitors who permitted analytics are counted anywhere. There is no total, and estimating one from the tracked share would be a guess presented as a measurement."
          />
          <MetricCard
            label="Advertising impressions and clicks"
            value={null}
            unavailableReason="No advertising account is connected. Impressions and clicks live in the platform, not here."
          />
          <MetricCard
            label="Spend, cost per lead, cost per acquisition"
            value={null}
            unavailableReason="No spend data exists in this system. These appear once an authorized advertising account is connected and its figures are imported."
          />
          <MetricCard
            label="Revenue and return on ad spend"
            value={null}
            unavailableReason="No revenue or payment data exists here. A converted lead is an administrator's note that the work was won, not a confirmed payment."
          />
        </div>
      </Panel>

      {/* --- tracking coverage -------------------------------------------- */}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel className="overflow-hidden">
          <PanelHeader title="Coverage" description="All leads ever received, by what is known about them." />
          <ul className="divide-y" style={{ borderColor: 'var(--rb-ad-line)' }}>
            {[
              ['Leads with a tracked visitor', coverage.trackedLeads, 'Submitted by a session that had permitted analytics.'],
              [
                'Leads with no visitor',
                coverage.leads - coverage.trackedLeads,
                'Untracked. The visitor had not permitted analytics, or arrived before tracking existed.',
              ],
              [
                'Leads with campaign attribution',
                coverage.campaignAttributedLeads,
                'A campaign link was seen on the submission itself — independent of optional tracking.',
              ],
              [
                'Leads with nothing captured',
                coverage.historicalUnknown,
                'Not known to be direct traffic. Mostly leads received before GP-05.',
              ],
            ].map(([title, value, means]) => (
              <li key={String(title)} className="flex items-start justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-ink text-[0.9rem] font-medium">{title}</p>
                  <p className="text-subtle mt-0.5 max-w-md text-[0.82rem]">{means}</p>
                </div>
                <span className="font-display text-heading shrink-0 text-[1.1rem] font-semibold">{value}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="overflow-hidden">
          <PanelHeader
            title="Advertising integrations"
            description="Every destination and the state it is actually in."
          />
          <ul className="divide-y" style={{ borderColor: 'var(--rb-ad-line)' }}>
            {integrations.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-ink text-[0.9rem] font-medium">{item.displayName}</p>
                  <p className="text-subtle text-[0.82rem]">needs {item.requiredConsent} permission</p>
                </div>
                <Pill tone={item.mode === 'disabled' ? 'neutral' : item.mode === 'live' ? 'danger' : 'accent'}>
                  {item.mode}
                </Pill>
              </li>
            ))}
          </ul>
          <div className="px-5 py-4">
            <LinkButton href="/admin/marketing/integrations">Integration settings</LinkButton>
          </div>
        </Panel>
      </div>

      <InlineMessage tone={live.length ? 'warning' : 'info'} className="mt-6">
        {live.length
          ? `${live.length} destination(s) are set to live. Delivery still requires the production environment guard, which is not enabled here.`
          : 'No advertising destination is switched on. Nothing is loaded in a visitor’s browser and nothing is delivered to any platform.'}
      </InlineMessage>
    </>
  );
}
