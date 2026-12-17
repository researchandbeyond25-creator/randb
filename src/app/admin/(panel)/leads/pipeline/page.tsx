import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { moveOnBoard } from '@/app/admin/crm-actions';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { PriorityPill, ScoreBadge } from '@/components/admin/crm/pills';
import { FilterBar } from '@/components/admin/kit/controls';
import { LinkButton, PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { assignableAdmins, boardColumns, BOARD_COLUMN_LIMIT, type LeadFilters } from '@/lib/crm/leads';
import { BOARD_STAGES, SELECTABLE_STAGES, stageOf } from '@/lib/crm/lifecycle';
import { formatDate } from '@/lib/format';

/**
 * GP-05 — the pipeline board.
 *
 * Two decisions worth stating.
 *
 * **It is bounded.** Each column loads at most {@link BOARD_COLUMN_LIMIT} cards and shows
 * the true total above them, so a column reads "12 of 47" rather than quietly pretending
 * 12 is all there is. A board that loaded every open lead would put the entire customer
 * base in one page payload and get slower every week; the list screen is where you go
 * through all of them, with paging.
 *
 * **Moving a lead is a form, not a drag.** Every card carries a stage select and a Move
 * button, which works with a keyboard, a screen reader and a phone, needs no JavaScript,
 * and is a real server action with the lifecycle rules behind it. Drag and drop was
 * optional in the brief; this is the part that had to work.
 *
 * A stage that requires a reason — On hold, Lost, Disqualified — cannot be set from a card,
 * because a card has nowhere to type one. Choosing it sends you to the lead, where you can.
 */

type Query = { owner?: string; q?: string; saved?: string; error?: string };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requirePermission('leads.view');
  const params = await searchParams;

  const filters: LeadFilters = { viewer: admin, owner: params.owner, q: params.q };
  const [columns, owners] = await Promise.all([boardColumns(filters), assignableAdmins()]);

  const linkFor = (owner: string) => {
    const next = new URLSearchParams();
    if (owner) next.set('owner', owner);
    if (params.q) next.set('q', params.q);
    const qs = next.toString();
    return qs ? `/admin/leads/pipeline?${qs}` : '/admin/leads/pipeline';
  };

  const onBoard = columns.reduce((sum, column) => sum + column.total, 0);

  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Open leads by stage. Closed outcomes — lost and disqualified — are on the list rather than the board."
        meta={<span className="text-muted text-[0.86rem]">{onBoard} leads on the board</span>}
        actions={<LinkButton href="/admin/leads">Full list</LinkButton>}
      />

      <CrmFlash saved={params.saved} error={params.error} />

      <Panel className="mb-5 p-3.5">
        <FilterBar
          label="Filter by owner"
          active={params.owner ?? ''}
          hrefFor={linkFor}
          options={[
            { value: '', label: 'Everyone' },
            { value: String(admin.id), label: 'Mine' },
            { value: 'unassigned', label: 'Unassigned' },
            ...owners.filter((o) => o.id !== admin.id).map((o) => ({ value: String(o.id), label: o.name })),
          ]}
        />
      </Panel>

      {/* One horizontal scroller holding fixed-width columns: the usual board shape, and
          the only layout that stays usable at seven stages on a laptop. */}
      <div className="-mx-1 overflow-x-auto pb-2">
        <div className="flex min-w-max items-start gap-3 px-1">
          {columns.map((column) => {
            const stage = stageOf(column.stage);
            return (
              <section
                key={column.stage}
                aria-labelledby={`col-${column.stage}`}
                className="ad-card w-[17.5rem] shrink-0 overflow-hidden"
              >
                <div
                  className="flex items-baseline justify-between gap-2 px-3.5 py-2.5"
                  style={{ borderBottom: '1px solid var(--rb-ad-line)' }}
                >
                  <h2 id={`col-${column.stage}`} className="font-display text-heading text-[0.9rem] font-semibold">
                    {stage.label}
                  </h2>
                  <span className="text-subtle shrink-0 text-[0.78rem]">
                    {column.rows.length < column.total ? `${column.rows.length} of ${column.total}` : column.total}
                  </span>
                </div>

                {column.rows.length === 0 ? (
                  <p className="text-subtle px-3.5 py-5 text-[0.84rem]">Nothing at this stage.</p>
                ) : (
                  <ul className="space-y-2 p-2.5">
                    {column.rows.map((row) => (
                      <li key={row.id} className="rounded-lg p-2.5" style={{ background: 'var(--rb-ad-head)' }}>
                        <Link href={`/admin/leads/${row.id}`} className="block hover:underline">
                          <span className="text-heading text-[0.84rem] font-semibold">{row.ref_code}</span>
                          <span className="text-ink mt-0.5 block truncate text-[0.86rem]" data-customer="true">
                            {row.name}
                          </span>
                        </Link>
                        <p className="text-muted mt-0.5 truncate text-[0.8rem]">
                          {row.interest_title || row.service_title || 'Nothing specified'}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <PriorityPill priority={row.priority} />
                          <ScoreBadge score={row.score} source={row.score_source} />
                        </div>
                        <p className="text-subtle mt-1 text-[0.76rem]">
                          {row.assigned_name ?? 'Unassigned'} · {formatDate(row.created_at)}
                          {row.overdue_tasks > 0 ? ` · ${row.overdue_tasks} overdue` : ''}
                        </p>

                        <form action={moveOnBoard} className="mt-2 flex items-center gap-1.5">
                          <input type="hidden" name="id" value={row.id} />
                          <label htmlFor={`move-${row.id}`} className="sr-only">
                            Move {row.ref_code} to another stage
                          </label>
                          <select
                            id={`move-${row.id}`}
                            name="stage"
                            defaultValue=""
                            className="ad-input h-8 min-w-0 flex-1 !py-0 text-[0.8rem]"
                          >
                            <option value="" disabled>
                              Move to…
                            </option>
                            {SELECTABLE_STAGES.filter((s) => s.value !== row.stage).map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                                {s.requiresReason ? ' (needs a reason)' : ''}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="ad-btn ad-btn-ghost h-8 shrink-0 !px-2 text-[0.8rem]">
                            Move
                          </button>
                        </form>
                      </li>
                    ))}
                    {column.rows.length < column.total ? (
                      <li>
                        <Link
                          href={`/admin/leads?stage=${column.stage}${params.owner ? `&owner=${params.owner}` : ''}`}
                          className="text-signal-600 block px-1 py-1.5 text-[0.82rem] font-semibold hover:underline"
                        >
                          See all {column.total} →
                        </Link>
                      </li>
                    ) : null}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <p className="text-subtle mt-4 text-[0.8rem]">
        Each column loads at most {BOARD_COLUMN_LIMIT} cards. {BOARD_STAGES.length} stages are shown; lost and
        disqualified leads stay on the list so the board is a picture of live work.
      </p>
    </>
  );
}
