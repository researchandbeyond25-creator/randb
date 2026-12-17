import { requirePermission } from '@/lib/access/guard';
import { ProvenancePill } from '@/components/admin/crm/pills';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { PROVENANCE_MEANING, SOURCE_LABELS, type LeadSource, type Provenance } from '@/lib/crm/attribution';
import { interestKindLabel } from '@/lib/crm/intents';
import {
  COMPANY_WIDE_METRICS,
  attributionCoverage,
  interestDemand,
  isPeriod,
  PERIODS,
  periodOf,
  rate,
  sourceDistribution,
  type PeriodValue,
} from '@/lib/crm/metrics';

/**
 * GP-05 — lead attribution.
 *
 * What this screen reports is how each lead reached the website, counted from the lead
 * records themselves. Every figure is a count of leads.
 *
 * What it refuses to report, and says so in place of each figure: visitors, impressions,
 * clicks, spend, cost per acquisition, return on ad spend and revenue. None of them exist
 * anywhere in this database — the site runs no analytics and is connected to no
 * advertising account — and a plausible-looking number in their place would be worse than
 * their absence.
 *
 * The distinction the page is built around is **provenance**: whether a campaign link was
 * actually seen on the request, whether only a referring site was, whether neither was, or
 * whether an administrator typed it in afterwards. A lead with nothing captured is
 * reported as *not captured*, never as direct traffic.
 */

type Query = { period?: string };

export default async function AttributionPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const label = periodOf(period).label.toLowerCase();

  const [coverage, sources, interests] = await Promise.all([
    // Company-wide under `marketing.view`, for the reason given in campaigns/page.tsx.
    attributionCoverage(COMPANY_WIDE_METRICS),
    sourceDistribution(period, COMPANY_WIDE_METRICS),
    interestDemand(period, COMPANY_WIDE_METRICS),
  ]);

  const sourceTotal = sources.reduce((sum, row) => sum + row.n, 0);
  const interestMax = interests.reduce((max, row) => Math.max(max, row.leads), 0);
  const coveragePct = rate(coverage.captured, coverage.total);

  return (
    <>
      <PageHeader
        title="Lead attribution"
        description="How leads reached the website, counted from the leads themselves."
        actions={<LinkButton href="/admin/marketing/campaigns">Campaign performance</LinkButton>}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing/attribution?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Leads with a source"
          value={coverage.captured}
          compare={coveragePct === null ? 'No leads yet' : `${coveragePct}% of all ${coverage.total} leads`}
          hint="Attribution was captured, or recorded by an administrator."
        />
        <MetricCard
          label="Source not captured"
          value={coverage.unknown}
          hint="Mostly leads received before GP-05. Not known to be direct traffic."
        />
        <MetricCard
          label="Website visitors"
          value={null}
          unavailableReason="The site runs no analytics and no tracking scripts, so visits are not counted anywhere. Without a visitor count there is no visitor-to-lead rate either."
        />
        <MetricCard
          label="Advertising spend"
          value={null}
          unavailableReason="This website is not connected to any advertising account. Spend, cost per lead and return on ad spend are not available here."
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {/* --- provenance --------------------------------------------------- */}
        <Panel className="overflow-hidden">
          <PanelHeader
            title="How the source was determined"
            description="All leads ever received, by what the website could actually observe."
          />
          <ul>
            {coverage.by_provenance.map((row) => (
              <li
                key={row.key}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 py-3"
                style={{ borderTop: '1px solid var(--rb-ad-line)' }}
              >
                <div className="min-w-0">
                  <ProvenancePill provenance={row.key as Provenance} />
                  <p className="text-subtle mt-1 max-w-md text-[0.82rem]">
                    {PROVENANCE_MEANING[row.key as Provenance] ?? ''}
                  </p>
                </div>
                <span className="font-display text-heading shrink-0 text-[1.1rem] font-semibold">{row.n}</span>
              </li>
            ))}
          </ul>
        </Panel>

        {/* --- source mix ---------------------------------------------------- */}
        <Panel className="overflow-hidden">
          <PanelHeader title="Source mix" description={`Leads received in the ${label}.`} />
          {sources.length === 0 ? (
            <EmptyState title="No leads in this period" hint="Try a longer period." />
          ) : (
            <ul className="space-y-3 px-5 py-4">
              {sources.map((row) => {
                const share = rate(row.n, sourceTotal);
                return (
                  <li key={row.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-ink min-w-0 truncate text-[0.88rem]">
                        {SOURCE_LABELS[row.key as LeadSource] ?? row.key}
                      </span>
                      <span className="text-heading shrink-0 text-[0.88rem] font-semibold">
                        {row.n}
                        {share === null ? '' : ` · ${share}%`}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-1.5 overflow-hidden rounded-full"
                      style={{ background: 'var(--rb-ad-head)' }}
                      role="presentation"
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${share ?? 0}%`, background: 'var(--rb-accent)' }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* --- what leads want ---------------------------------------------- */}
        <Panel className="overflow-hidden xl:col-span-2">
          <PanelHeader
            title="What leads are asking about"
            description={`The service, product, project or case study named on the lead. ${periodOf(period).label}.`}
          />
          {interests.length === 0 ? (
            <EmptyState title="Nothing to compare yet" hint="This fills in as leads name what they are interested in." />
          ) : (
            <ul className="space-y-3 px-5 py-4">
              {interests.map((row) => (
                <li key={`${row.kind}-${row.label}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-ink min-w-0 truncate text-[0.88rem]">
                      {row.label}
                      <span className="text-subtle"> · {interestKindLabel(row.kind)}</span>
                    </span>
                    <span className="text-heading shrink-0 text-[0.88rem] font-semibold">
                      {row.leads} lead{row.leads === 1 ? '' : 's'}
                      {row.converted > 0 ? ` · ${row.converted} converted` : ''}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full"
                    style={{ background: 'var(--rb-ad-head)' }}
                    role="presentation"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${interestMax ? Math.round((row.leads / interestMax) * 100) : 0}%`,
                        background: 'var(--rb-accent)',
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <InlineMessage tone="info" className="mt-6">
        Attribution on this page is a property of each lead, captured from the request that created it, and it works
        whether or not the visitor permitted anything optional. GP-06 added first-party session tracking on top of it:
        a pseudonymous visitor identifier exists only for a visitor who permitted analytics, and no third-party tag is
        loaded on the public site while every destination stays disabled. Session-level figures are on Acquisition; the
        counts here are leads.
      </InlineMessage>
    </>
  );
}
