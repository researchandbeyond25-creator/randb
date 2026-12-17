import { requirePermission } from '@/lib/access/guard';
import { aggregateScopeClause } from '@/lib/access/session';
import Link from 'next/link';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { CompletenessMeter, PriorityPill, ScoreBadge, StagePill } from '@/components/admin/crm/pills';
import { FilterBar, Pagination } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { listLeads, PAGE_SIZE, QUALIFICATION_FILTERS } from '@/lib/crm/leads';
import { snapshot } from '@/lib/crm/metrics';
import { BANDS, completenessOfAnswers, CRITERIA, EVIDENCE_CAUTION } from '@/lib/crm/scoring';
import { formatDate } from '@/lib/format';

/**
 * GP-05 — the qualification queue.
 *
 * A working view over the same one pipeline, ordered by what most needs a decision: leads
 * nobody has assessed come first, because an unassessed lead is the one real blind spot —
 * not a bad lead, just an unknown one.
 *
 * The model itself is published on this page. The owner can read every question, its
 * weight and the reason for that weight, which is the whole point of a deterministic
 * score: it has to be arguable. Nothing here is predictive, and no lead is ever rejected
 * because of a number.
 */

type Query = { qualification?: string; page?: string; saved?: string; error?: string };

export default async function QualificationPage({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requirePermission('leads.qualify');
  const params = await searchParams;
  const filter = QUALIFICATION_FILTERS.some((f) => f.value === params.qualification)
    ? params.qualification!
    : 'unassessed';

  const [{ rows, total, page, pages }, counts] = await Promise.all([
    // Open leads only: assessing something already won or lost is busywork.
    listLeads(
      { viewer: admin, qualification: filter, stage: 'open', sort: filter === 'unassessed' ? 'oldest' : 'score' },
      Math.max(1, Number(params.page) || 1),
    ),
    // GP-08.1 — the headline counts on this screen are counted inside the same record
    // scope as the list beneath them, unless this administrator holds
    // `dashboard.company_metrics`. A count and the list it summarizes must agree.
    snapshot('all', aggregateScopeClause(admin, 'i', 1)),
  ]);

  const hrefFor = (value: string, nextPage?: string) => {
    const q = new URLSearchParams({ qualification: value });
    if (nextPage) q.set('page', nextPage);
    return `/admin/leads/qualification?${q.toString()}`;
  };

  const weightTotal = CRITERIA.reduce((sum, c) => sum + c.weight, 0);

  return (
    <>
      <PageHeader
        title="Qualification"
        description="Which open leads are worth real time, and which still need a conversation before anyone can say."
        actions={<LinkButton href="/admin/leads">All leads</LinkButton>}
      />

      <CrmFlash saved={params.saved} error={params.error} />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Not assessed"
          value={counts.unassessed}
          hint="No qualification answers recorded. Not a judgement — simply unknown."
          href={hrefFor('unassessed')}
        />
        <MetricCard label="Reached qualified" value={counts.qualified} hint="Have been marked Qualified at some point." />
        <MetricCard label="Active opportunities" value={counts.active} hint="In Qualified, Proposal or Negotiation right now." />
        <MetricCard
          label="Predicted win likelihood"
          value={null}
          unavailableReason="This system has no closed-deal history to calibrate a probability against, so it does not publish one. The score bands are working defaults, not predictions."
        />
      </div>

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Filter by assessment"
          active={filter}
          hrefFor={hrefFor}
          options={QUALIFICATION_FILTERS.map((f) => ({ value: f.value, label: f.label }))}
        />
      </Panel>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title={filter === 'unassessed' ? 'Every open lead has been assessed' : 'No open leads in this band'}
            hint="Open a lead to answer its qualification questions."
            href="/admin/leads"
            cta="Go to the leads list"
          />
        ) : (
          <ul>
            {rows.map((row) => (
              <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                <Link href={`/admin/leads/${row.id}`} className="hover:bg-ad-hover block px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                    <div className="min-w-0">
                      <span className="text-heading font-semibold">{row.ref_code}</span>
                      <span className="text-ink ms-2 text-[0.9rem]" data-customer="true">
                        {row.name}
                      </span>
                      <p className="text-muted mt-0.5 text-[0.85rem]">
                        {row.interest_title || row.service_title || 'Nothing specified'}
                        <span className="text-subtle"> · received {formatDate(row.created_at)}</span>
                        <span className="text-subtle"> · {row.age_days}d old</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <ScoreBadge score={row.score} source={row.score_source} />
                      <CompletenessMeter completeness={completenessOfAnswers(row.qualification)} />
                      <PriorityPill priority={row.priority} />
                      <StagePill stage={row.stage} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={page}
          pageCount={pages}
          total={total}
          pageSize={PAGE_SIZE}
          hrefFor={(n) => hrefFor(filter, String(n))}
        />
      </Panel>

      {/* --- the model, in the open ---------------------------------------- */}
      <Panel className="mt-6 overflow-hidden">
        <PanelHeader
          title="How the score is worked out"
          description={`Seven questions, fixed weights adding to ${weightTotal}, one arithmetic step. No machine learning and no prediction.`}
        />
        <div className="hidden md:block">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Scoring model</caption>
            <thead>
              <tr>
                <th scope="col" className="ad-th">Question</th>
                <th scope="col" className="ad-th">Weight</th>
                <th scope="col" className="ad-th">Why it carries that weight</th>
              </tr>
            </thead>
            <tbody>
              {CRITERIA.map((criterion) => (
                <tr key={criterion.key} className="ad-row">
                  <td className="ad-td">
                    <span className="text-heading font-medium">{criterion.label}</span>
                    <span className="text-subtle mt-0.5 block text-[0.82rem]">{criterion.question}</span>
                  </td>
                  <td className="ad-td whitespace-nowrap font-semibold">{criterion.weight}</td>
                  <td className="ad-td text-muted max-w-[26rem] text-[0.86rem]">{criterion.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="md:hidden">
          {CRITERIA.map((criterion) => (
            <li key={criterion.key} className="px-5 py-3.5" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
              <p className="text-heading text-[0.9rem] font-semibold">
                {criterion.label} <span className="text-subtle font-normal">· weight {criterion.weight}</span>
              </p>
              <p className="text-muted mt-0.5 text-[0.85rem]">{criterion.question}</p>
              <p className="text-subtle mt-1 text-[0.82rem]">{criterion.rationale}</p>
            </li>
          ))}
        </ul>

        <div className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
          <p className="text-heading text-[0.88rem] font-semibold">Bands</p>
          <ul className="mt-1.5 space-y-1 text-[0.86rem]">
            {BANDS.map((band) => (
              <li key={band.id} className="text-muted">
                <span className="text-heading font-medium">{band.label}</span> — {band.hint}
              </li>
            ))}
          </ul>
        </div>

        {/*
          The second number, explained where the first one is. Added in GP-06 because a
          score of 100 from one answer is arithmetically correct and practically misleading,
          and the honest fix is a separate measure rather than a quieter score.
        */}
        <div className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
          <p className="text-heading text-[0.88rem] font-semibold">Assessment completeness</p>
          <p className="text-muted mt-1.5 text-[0.86rem]">
            Beside every score is how much of the assessment it rests on — the share of the {weightTotal} points of
            weight that have actually been answered, and the number of questions. It is measured by weight, not by
            question count, because the questions are not equal: service suitability is worth 20 and feasibility 8.
          </p>
          <p className="text-muted mt-1.5 text-[0.86rem]">
            A score of {EVIDENCE_CAUTION.minScore} or more built on less than {EVIDENCE_CAUTION.maxCompletenessPercent}%
            of the assessment is flagged on the lead as <em>high score, limited assessment</em>. That is a statement
            about how much was looked at, not a confidence interval and not a probability. It changes no stage, no
            priority and no status.
          </p>
          <p className="text-subtle mt-1.5 text-[0.84rem]">
            Setting a score by hand does not raise completeness. An override is a judgement about the conclusion, not an
            answer to a question.
          </p>
        </div>
      </Panel>

      <InlineMessage tone="info" className="mt-5">
        An unanswered question is left out of the calculation rather than counted against the lead, so a lead assessed
        on two questions out of seven shows a score next to &ldquo;2 of 7 assessed&rdquo; instead of looking weak. The
        weights live in one file and changing a number there changes every score and breakdown.
      </InlineMessage>
    </>
  );
}
