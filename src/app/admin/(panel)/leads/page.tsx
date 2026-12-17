import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import {
  CompletenessMeter,
  IntentPill,
  PriorityPill,
  ScoreBadge,
  SourcePill,
  StagePill,
} from '@/components/admin/crm/pills';
import { completenessOfAnswers } from '@/lib/crm/scoring';
import { FilterBar, Pagination, SearchField } from '@/components/admin/kit/controls';
import { EmptyState } from '@/components/admin/kit/feedback';
import { LinkButton, PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { SOURCE_LABELS, type LeadSource } from '@/lib/crm/attribution';
import { INTEREST_KINDS } from '@/lib/crm/intents';
import {
  assignableAdmins,
  FOLLOW_UP_FILTERS,
  knownCampaigns,
  listLeads,
  PAGE_SIZE,
  QUALIFICATION_FILTERS,
  SORTS,
  stageCounts,
  type LeadFilters,
} from '@/lib/crm/leads';
import { PRIORITIES, STAGES } from '@/lib/crm/lifecycle';
import { formatDate, formatDateTime } from '@/lib/format';

/**
 * GP-05 — the lead list: one pipeline, one list.
 *
 * This screen replaces the GP-03 project-requests list rather than sitting beside it.
 * `/admin/inquiries` now forwards here, because two lists over the same table is exactly
 * how an owner ends up working a lead in one place that is already closed in the other.
 *
 * Filtering, counting, sorting and paging all happen in SQL (`src/lib/crm/leads.ts`). The
 * customer table is the one that grows without limit, so the browser is never sent more
 * than a page of it — and a filtered view is a URL, which means it can be bookmarked,
 * reloaded and shared with a colleague.
 */

type Query = {
  q?: string;
  stage?: string;
  priority?: string;
  source?: string;
  campaign?: string;
  owner?: string;
  interest?: string;
  qualification?: string;
  follow_up?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: string;
  saved?: string;
  error?: string;
};

/** The quick stage groupings, which are what the owner actually works by. */
const STAGE_GROUPS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'active', label: 'Active opportunities' },
  { value: 'closed', label: 'Closed' },
];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requirePermission('leads.view');
  const params = await searchParams;

  const filters: LeadFilters = {
    viewer: admin,
    q: params.q,
    stage: params.stage,
    priority: params.priority,
    source: params.source,
    campaign: params.campaign,
    owner: params.owner,
    interest: params.interest,
    qualification: params.qualification,
    followUp: params.follow_up,
    from: params.from,
    to: params.to,
    sort: params.sort,
  };

  const [{ rows, total, page, pages }, counts, owners, campaigns] = await Promise.all([
    listLeads(filters, Math.max(1, Number(params.page) || 1)),
    stageCounts(filters),
    assignableAdmins(),
    knownCampaigns(),
  ]);

  /** Rebuilds the query string with one or more parameters changed. An empty value clears. */
  const linkFor = (overrides: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === 'saved' || key === 'error') continue;
      if (typeof value === 'string' && value !== '') next.set(key, value);
    }
    for (const [key, value] of Object.entries(overrides)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    // Any filter change returns to page one: page 4 of a different filter is usually empty.
    if (!('page' in overrides)) next.delete('page');
    const qs = next.toString();
    return qs ? `/admin/leads?${qs}` : '/admin/leads';
  };

  const activeStageGroup = STAGE_GROUPS.some((g) => g.value === (params.stage ?? '')) ? (params.stage ?? '') : '';

  // A single "Clear" is more useful than a remove button per filter, and it is honest
  // about how many filters are actually narrowing the list.
  const narrowing = [
    params.q,
    params.stage,
    params.priority,
    params.source,
    params.campaign,
    params.owner,
    params.interest,
    params.qualification,
    params.follow_up,
    params.from,
    params.to,
  ].filter(Boolean).length;

  const groupCount = (value: string) => {
    if (value === '') return counts[''] ?? 0;
    const kinds =
      value === 'open'
        ? ['new', 'contacted', 'qualifying', 'qualified', 'proposal', 'negotiation', 'on_hold']
        : value === 'active'
          ? ['qualified', 'proposal', 'negotiation']
          : ['converted', 'lost', 'disqualified', 'closed_unspecified'];
    return kinds.reduce((sum, stage) => sum + (counts[stage] ?? 0), 0);
  };

  return (
    <>
      <PageHeader
        title="Leads"
        description="Every enquiry received through the website, in one pipeline."
        meta={
          <span className="text-muted text-[0.86rem]">
            {total} lead{total === 1 ? '' : 's'}
            {narrowing > 0 ? ` matching ${narrowing} filter${narrowing === 1 ? '' : 's'}` : ' in total'}
          </span>
        }
        actions={
          <>
            <LinkButton href="/admin/leads/pipeline">Pipeline board</LinkButton>
            <LinkButton href={linkFor({ owner: String(admin.id) })} variant="primary">
              Assigned to me
            </LinkButton>
          </>
        }
      />

      <CrmFlash saved={params.saved} error={params.error} />

      {/* --- filters ------------------------------------------------------- */}
      <Panel className="mb-5 p-3.5">
        <form action="/admin/leads" className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <FilterBar
              label="Filter by pipeline position"
              active={activeStageGroup}
              hrefFor={(value) => linkFor({ stage: value })}
              options={STAGE_GROUPS.map((g) => ({ ...g, count: groupCount(g.value) }))}
            />
            <div className="flex w-full min-w-0 justify-end sm:ms-auto sm:w-auto sm:flex-1">
              <SearchField
                label="Search leads"
                placeholder="Name, email, phone or reference"
                defaultValue={params.q ?? ''}
                hidden={{
                  stage: params.stage || undefined,
                  owner: params.owner || undefined,
                  source: params.source || undefined,
                  campaign: params.campaign || undefined,
                  qualification: params.qualification || undefined,
                  follow_up: params.follow_up || undefined,
                  sort: params.sort || undefined,
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <Select label="Stage" name="stage" value={params.stage ?? ''} options={[{ value: '', label: 'Any stage' }, ...STAGES.map((s) => ({ value: s.value, label: `${s.label}${counts[s.value] ? ` (${counts[s.value]})` : ''}` }))]} />
            <Select label="Owner" name="owner" value={params.owner ?? ''} options={[{ value: '', label: 'Anyone' }, { value: 'unassigned', label: 'Unassigned' }, ...owners.map((o) => ({ value: String(o.id), label: o.name }))]} />
            <Select label="Priority" name="priority" value={params.priority ?? ''} options={[{ value: '', label: 'Any' }, ...PRIORITIES.map((p) => ({ value: p.value, label: p.label }))]} />
            <Select label="Source" name="source" value={params.source ?? ''} options={[{ value: '', label: 'Any' }, ...(Object.keys(SOURCE_LABELS) as LeadSource[]).map((s) => ({ value: s, label: SOURCE_LABELS[s] }))]} />
            <Select
              label="Campaign"
              name="campaign"
              value={params.campaign ?? ''}
              options={[
                { value: '', label: campaigns.length ? 'Any campaign' : 'No campaigns yet' },
                ...campaigns.map((c) => ({ value: c.campaign, label: `${c.campaign} (${c.leads})` })),
              ]}
            />
            <Select label="Interest" name="interest" value={params.interest ?? ''} options={[{ value: '', label: 'Anything' }, ...Object.entries(INTEREST_KINDS).map(([key, spec]) => ({ value: key, label: spec.label }))]} />
            <Select label="Qualification" name="qualification" value={params.qualification ?? ''} options={[{ value: '', label: 'Any' }, ...QUALIFICATION_FILTERS.map((f) => ({ value: f.value, label: f.label }))]} />
            <Select label="Follow-up" name="follow_up" value={params.follow_up ?? ''} options={[{ value: '', label: 'Any' }, ...FOLLOW_UP_FILTERS.map((f) => ({ value: f.value, label: f.label }))]} />
            <Select label="Received from" name="from" value={params.from ?? ''} type="date" />
            <Select label="Received to" name="to" value={params.to ?? ''} type="date" />
            <Select label="Sort" name="sort" value={params.sort ?? ''} options={SORTS.map((s) => ({ value: s.value, label: s.label }))} />
            {params.q ? <input type="hidden" name="q" value={params.q} /> : null}
            <button type="submit" className="ad-btn ad-btn-primary">
              Apply
            </button>
            {narrowing > 0 ? (
              <Link href="/admin/leads" className="ad-btn ad-btn-ghost">
                Clear
              </Link>
            ) : null}
          </div>
        </form>
      </Panel>

      {/* --- list ---------------------------------------------------------- */}
      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title="No leads match this view"
            hint={
              narrowing > 0
                ? 'Try clearing a filter, or searching for something shorter.'
                : 'Enquiries submitted through the website appear here straight away.'
            }
            href={narrowing > 0 ? '/admin/leads' : undefined}
            cta={narrowing > 0 ? 'Clear the filters' : undefined}
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">Leads</caption>
                <thead>
                  <tr>
                    <th scope="col" className="ad-th">Reference</th>
                    <th scope="col" className="ad-th">Customer</th>
                    <th scope="col" className="ad-th">Wants</th>
                    <th scope="col" className="ad-th">Stage</th>
                    <th scope="col" className="ad-th">Score</th>
                    <th scope="col" className="ad-th">Owner</th>
                    <th scope="col" className="ad-th">Source</th>
                    <th scope="col" className="ad-th">Next follow-up</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="ad-row">
                      <td className="ad-td whitespace-nowrap">
                        <Link href={`/admin/leads/${row.id}`} className="text-heading font-semibold hover:underline">
                          {row.ref_code}
                        </Link>
                        <span className="text-subtle block text-[0.76rem]">
                          {row.age_days === 0 ? 'today' : `${row.age_days}d old`}
                        </span>
                      </td>
                      <td className="ad-td" data-customer="true">
                        <span className="text-ink block font-medium">{row.name}</span>
                        <span className="text-subtle block text-[0.78rem]">{row.email}</span>
                      </td>
                      <td className="ad-td max-w-[15rem]">
                        <span className="text-ink block truncate text-[0.88rem]">
                          {row.interest_title || row.service_title || '—'}
                        </span>
                        <span className="mt-1 inline-flex flex-wrap gap-1">
                          <IntentPill intent={row.intent} />
                        </span>
                      </td>
                      <td className="ad-td">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <StagePill stage={row.stage} />
                          <PriorityPill priority={row.priority} />
                        </span>
                      </td>
                      <td className="ad-td whitespace-nowrap">
                        <ScoreBadge score={row.score} source={row.score_source} />
                        {/* How much was assessed, under the score it produced — never merged into it. */}
                        <span className="mt-1 block">
                          <CompletenessMeter completeness={completenessOfAnswers(row.qualification)} showBar={false} />
                        </span>
                      </td>
                      <td className="ad-td whitespace-nowrap">
                        {row.assigned_name ?? <span className="text-subtle">Unassigned</span>}
                      </td>
                      <td className="ad-td whitespace-nowrap">
                        <SourcePill source={row.source} />
                        {row.utm_campaign ? (
                          <span className="text-subtle mt-1 block max-w-[10rem] truncate text-[0.76rem]">
                            {row.utm_campaign}
                          </span>
                        ) : null}
                      </td>
                      <td className="ad-td whitespace-nowrap">
                        {row.next_follow_up_at ? (
                          <>
                            <span className="text-ink text-[0.86rem]">{formatDateTime(row.next_follow_up_at)}</span>
                            {row.overdue_tasks > 0 ? (
                              <span className="block text-[0.76rem] font-semibold" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
                                {row.overdue_tasks} overdue
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-subtle text-[0.84rem]">Nothing scheduled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Below `md`, one card per lead: nothing is lost to a sideways scroll. */}
            <ul className="md:hidden">
              {rows.map((row) => (
                <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <Link href={`/admin/leads/${row.id}`} className="hover:bg-ad-hover block px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-heading font-semibold">{row.ref_code}</span>
                      <span className="inline-flex flex-wrap gap-1.5">
                        <StagePill stage={row.stage} />
                        <PriorityPill priority={row.priority} />
                      </span>
                    </div>
                    <p className="text-ink mt-1 text-[0.88rem] font-medium" data-customer="true">
                      {row.name}
                    </p>
                    <p className="text-muted mt-0.5 text-[0.84rem]">
                      {row.interest_title || row.service_title || 'Nothing specified'}
                    </p>
                    <p className="text-subtle mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem]">
                      <ScoreBadge score={row.score} source={row.score_source} />
                      <CompletenessMeter completeness={completenessOfAnswers(row.qualification)} showBar={false} />
                      <span>· {row.assigned_name ?? 'Unassigned'}</span>
                      <span>· {formatDate(row.created_at)}</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <Pagination
          page={page}
          pageCount={pages}
          total={total}
          pageSize={PAGE_SIZE}
          hrefFor={(n) => linkFor({ page: String(n) })}
        />
      </Panel>

      <p className="text-subtle mt-5 text-[0.8rem]">
        Filtering, sorting and paging are done by the database, so this page never loads more than {PAGE_SIZE} customer
        records at a time.
      </p>
    </>
  );
}

/** A labelled filter control. Submits with the surrounding GET form, so each view is a URL. */
function Select({
  label,
  name,
  value,
  options,
  type,
}: {
  label: string;
  name: string;
  value: string;
  options?: { value: string; label: string }[];
  type?: 'date';
}) {
  const id = `filter-${name}`;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-subtle mb-1 block text-[0.74rem] font-semibold tracking-wide uppercase">
        {label}
      </label>
      {type === 'date' ? (
        <input id={id} name={name} type="date" defaultValue={value} className="ad-input w-[9.5rem]" />
      ) : (
        <select id={id} name={name} defaultValue={value} className="ad-input w-auto min-w-[8.5rem]">
          {(options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
