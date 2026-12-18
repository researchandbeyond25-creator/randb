import { requirePermission } from '@/lib/access/guard';
import { aggregateScopeClause, recordScopeClause } from '@/lib/access/session';
import Link from 'next/link';
import { cancelTask, completeTask, rescheduleTask } from '@/app/admin/crm-actions';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { StagePill } from '@/components/admin/crm/pills';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { LinkButton, PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { Tabs } from '@/components/admin/kit/Tabs';
import { BUSINESS_TZ } from '@/lib/crm/leads';
import { channelLabel, defaultDueAt, isTaskView, listTasks, taskCounts, TASK_VIEWS, type TaskView } from '@/lib/crm/tasks';
import { formatDateTime } from '@/lib/format';

/**
 * GP-05 — the follow-up queue.
 *
 * The one promise this screen is careful not to make: **nothing is sent automatically.**
 * This application is a request-driven Next.js server with no scheduler, no worker and no
 * queue, so a due follow-up cannot trigger an email, an SMS or a WhatsApp message. What it
 * can do is be visible, counted and badged the moment somebody opens the panel, and that
 * is what this is. Saying otherwise would be describing infrastructure that does not exist.
 *
 * Every "today", "overdue" and "upcoming" boundary is computed by Postgres in
 * {@link BUSINESS_TZ}, never from the browser's clock — so an administrator on a laptop set
 * to UTC sees the same list as the owner in Dhaka.
 */

type Query = { view?: string; mine?: string; saved?: string; error?: string };

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requirePermission('leads.view');
  const params = await searchParams;
  const view: TaskView = isTaskView(params.view) ? params.view : 'today';
  const mine = params.mine === '1';

  /**
   * GP-08.2-R — two scopes, deliberately, and they are not the same one.
   *
   * The **counts** may be company-wide: `dashboard.company_metrics` is a permission about
   * counted figures, and someone holding it is allowed to be told how much work the business
   * has. The **list** may not: every row names a lead and the customer on it, so it is
   * filtered by the record scope that decides which leads this administrator may open, with
   * no company-wide exception. When the two differ the header says so, because a total of 40
   * above a list of 6 is otherwise read as a bug.
   */
  const scope = aggregateScopeClause(admin, 'i', 1);
  const recordScope = recordScopeClause(admin, 'i', 1);
  const countsAreWider = scope.companyWide && recordScope.sql !== 'TRUE';

  const [tasks, counts, dueDefault] = await Promise.all([
    listTasks(view, { ownerId: admin.id, mineOnly: mine, scope: recordScope }),
    taskCounts(admin.id, scope),
    defaultDueAt(),
  ]);

  const hrefFor = (next: { view?: TaskView; mine?: string }) => {
    const q = new URLSearchParams();
    q.set('view', next.view ?? view);
    const m = next.mine ?? (mine ? '1' : '');
    if (m) q.set('mine', m);
    return `/admin/leads/follow-ups?${q.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Follow-ups"
        description="What you have promised to do, and when."
        meta={
          <>
            <Pill tone={counts.overdue > 0 ? 'danger' : 'neutral'}>{counts.overdue} overdue</Pill>
            <Pill tone={counts.today > 0 ? 'warning' : 'neutral'}>{counts.today} due today</Pill>
            <span className="text-subtle text-[0.82rem]">
              yours: {counts.mine_overdue} overdue, {counts.mine_today} today
            </span>
            {countsAreWider ? (
              <span className="text-subtle text-[0.82rem]">· counts company-wide, list your leads only</span>
            ) : null}
          </>
        }
        actions={
          <>
            <LinkButton href={hrefFor({ mine: mine ? '' : '1' })}>{mine ? 'Everyone' : 'Only mine'}</LinkButton>
            <LinkButton href="/admin/leads" variant="primary">
              All leads
            </LinkButton>
          </>
        }
      />

      <CrmFlash saved={params.saved} error={params.error} />

      <Tabs
        label="Follow-up views"
        active={view}
        items={TASK_VIEWS.map((v) => ({ id: v.value, label: v.label, href: hrefFor({ view: v.value }), count: counts[v.value] }))}
      />

      <InlineMessage tone="info" className="mb-5">
        These are reminders inside the panel. Nothing is emailed, texted or messaged on a schedule — this website has no
        background job runner. Dates are counted in {BUSINESS_TZ}.
      </InlineMessage>

      <Panel className="overflow-hidden">
        {tasks.length === 0 ? (
          <EmptyState
            title={
              view === 'overdue'
                ? 'Nothing is overdue'
                : view === 'today'
                  ? 'Nothing is due today'
                  : `No ${TASK_VIEWS.find((v) => v.value === view)?.label.toLowerCase()} follow-ups`
            }
            hint={mine ? 'This view is filtered to follow-ups assigned to you.' : 'Schedule one from a lead.'}
          />
        ) : (
          <ul>
            {tasks.map((task) => (
              <li key={task.id} className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
                  <div className="min-w-0">
                    <p className="text-heading text-[0.95rem] font-semibold">{task.title}</p>
                    <p className="text-muted mt-0.5 text-[0.85rem]">
                      <Link href={`/admin/leads/${task.lead_id}`} className="text-signal-600 font-semibold hover:underline">
                        {task.ref_code}
                      </Link>
                      <span className="text-subtle"> · </span>
                      <span data-customer="true">{task.lead_name}</span>
                      <span className="text-subtle"> · </span>
                      {channelLabel(task.channel)}
                      <span className="text-subtle"> · </span>
                      {task.assigned_name ?? 'unassigned'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <StagePill stage={task.lead_stage} />
                    <Pill tone={task.is_overdue ? 'danger' : task.is_due_today ? 'warning' : 'neutral'}>
                      {formatDateTime(task.due_at)}
                    </Pill>
                  </div>
                </div>

                {task.note ? <p className="text-ink mt-1.5 text-[0.86rem] whitespace-pre-wrap">{task.note}</p> : null}
                {task.outcome ? (
                  <p className="text-muted mt-1.5 text-[0.86rem]">
                    <span className="text-subtle">Outcome: </span>
                    {task.outcome}
                  </p>
                ) : null}

                {task.status === 'pending' ? (
                  <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2.5">
                    <form action={completeTask} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="task_id" value={task.id} />
                      <div className="min-w-[12rem]">
                        <label htmlFor={`out-${task.id}`} className="text-subtle block text-[0.76rem] font-semibold">
                          What happened
                        </label>
                        <input id={`out-${task.id}`} name="outcome" type="text" className="ad-input mt-1" />
                      </div>
                      <button type="submit" className="ad-btn ad-btn-primary">
                        Done
                      </button>
                    </form>
                    <form action={rescheduleTask} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="task_id" value={task.id} />
                      <div>
                        <label htmlFor={`when-${task.id}`} className="text-subtle block text-[0.76rem] font-semibold">
                          Move it to
                        </label>
                        <input
                          id={`when-${task.id}`}
                          name="due_at"
                          type="datetime-local"
                          defaultValue={dueDefault}
                          className="ad-input mt-1"
                        />
                      </div>
                      <button type="submit" className="ad-btn ad-btn-ghost">
                        Reschedule
                      </button>
                    </form>
                    <form action={cancelTask} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="task_id" value={task.id} />
                      <div className="min-w-[10rem]">
                        <label htmlFor={`why-${task.id}`} className="text-subtle block text-[0.76rem] font-semibold">
                          Cancel because
                        </label>
                        <input id={`why-${task.id}`} name="reason" type="text" className="ad-input mt-1" />
                      </div>
                      <button type="submit" className="ad-btn ad-btn-ghost">
                        Cancel
                      </button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="text-subtle mt-5 text-[0.8rem]">
        A follow-up due earlier today and not yet done appears under both &ldquo;Due today&rdquo; and
        &ldquo;Overdue&rdquo;. That is deliberate: both are true, and it is the one that needs dealing with.
      </p>
    </>
  );
}
