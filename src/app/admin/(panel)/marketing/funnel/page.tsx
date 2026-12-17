import { requirePermission } from '@/lib/access/guard';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { isPeriod, PERIODS, periodOf, rate, type PeriodValue } from '@/lib/crm/metrics';
import { funnel } from '@/lib/analytics/metrics';

/**
 * GP-06.4 — conversion funnel.
 *
 * Every stage names its reporting unit, because the stages are not all counted in the same
 * thing: the first four count **sessions** of consented visitors, the last three count
 * **leads**, which exist whether or not the visitor permitted analytics. Mixing the two into
 * one percentage would compare a number that only covers tracked traffic with one that covers
 * everybody.
 *
 * These are **independent stage totals**, not an ordered path. A session counted at
 * "form started" is not necessarily one of the sessions counted at "engaged", and this page
 * does not claim it is. The step-to-step percentages are shown only between stages that share
 * a unit, and are labelled as a ratio of totals rather than as a progression.
 */

export default async function FunnelPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requirePermission('marketing.view');
  const params = await searchParams;
  const period: PeriodValue = isPeriod(params.period) ? params.period : '30d';
  const stages = await funnel(period);
  const widest = Math.max(1, ...stages.map((s) => s.n));
  const measured = stages.some((s) => s.n > 0);

  return (
    <>
      <PageHeader
        title="Conversion funnel"
        description={`Stage totals for ${periodOf(period).label.toLowerCase()}. Each stage names what it counts.`}
      />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Period"
          active={period}
          hrefFor={(value) => `/admin/marketing/funnel?period=${value}`}
          options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
        />
      </Panel>

      <Panel padded>
        <PanelHeader
          title="Stages"
          description="Independent totals, not a traced path. A bar's width is its share of the largest stage, nothing more."
        />
        {!measured ? (
          <EmptyState
            title="Nothing measured in this period"
            hint="Session stages need a visitor who permitted analytics. Lead stages need an inquiry."
          />
        ) : (
          <ol className="mt-4 space-y-4">
            {stages.map((stage, index) => {
              const previous = index > 0 ? stages[index - 1] : null;
              const comparable = previous && previous.unit === stage.unit;
              const share = comparable ? rate(stage.n, previous.n) : null;
              return (
                <li key={stage.key}>
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-heading font-semibold">{stage.label}</span>
                    <span className="flex items-center gap-2">
                      <Pill tone={stage.unit === 'sessions' ? 'info' : 'neutral'}>
                        counted in {stage.unit}
                      </Pill>
                      <span className="text-heading text-step-1 font-semibold">{stage.n}</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--rb-ad-head)' }}>
                    <div
                      className="bg-signal h-full rounded-full"
                      style={{ width: `${Math.round((stage.n / widest) * 100)}%` }}
                    />
                  </div>
                  <p className="text-subtle mt-1.5 text-[0.82rem]">
                    {stage.means}
                    {share !== null ? (
                      <>
                        {' '}
                        <span className="text-muted">
                          · {share}% of the previous stage&rsquo;s total ({stage.unit})
                        </span>
                      </>
                    ) : previous ? (
                      <>
                        {' '}
                        <span className="text-muted">
                          · no ratio shown: the previous stage counts {previous.unit}
                        </span>
                      </>
                    ) : null}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        Session stages describe only visitors who permitted analytics. Lead stages describe every
        inquiry, consented or not, so a lead total can exceed the session total above it. That is
        expected and is not a measurement error.
      </InlineMessage>
    </>
  );
}
