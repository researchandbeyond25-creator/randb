import { requirePermission } from '@/lib/access/guard';
import { canReachLead } from '@/lib/access/session';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  addNote,
  assignLead,
  cancelTask,
  changeStage,
  completeTask,
  createTask,
  overrideScore,
  recordContact,
  recordQuotation,
  rescheduleTask,
  saveQualification,
  setLeadSource,
  setPriority,
} from '@/app/admin/crm-actions';
import { deleteInquiry } from '@/app/admin/actions';
import DeleteButton from '@/components/admin/DeleteButton';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import Timeline from '@/components/admin/crm/Timeline';
import {
  CompletenessMeter,
  IntentPill,
  PriorityPill,
  ProvenancePill,
  ScoreBadge,
  SourcePill,
  StagePill,
} from '@/components/admin/crm/pills';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { IconExternal } from '@/components/admin/icons';
import { IconFile } from '@/components/icons';
import { activityFor } from '@/lib/crm/activity';
import { UTM_KEYS } from '@/lib/crm/attribution';
import {
  describeInterest,
  notificationsFor,
  NOTIFICATION_STATUS_LABELS,
  NOTIFICATION_STATUS_TONE,
  NOTIFICATION_TYPE_LABELS,
} from '@/lib/crm/capture';
import { intentLabel, interestKindLabel } from '@/lib/crm/intents';
import { assignableAdmins, attributionFor, leadById } from '@/lib/crm/leads';
import { PRIORITIES, SELECTABLE_STAGES, stageOf } from '@/lib/crm/lifecycle';
import { completeness, CRITERIA, score as scoreOf } from '@/lib/crm/scoring';
import { defaultDueAt, TASK_CHANNELS, tasksFor, channelLabel } from '@/lib/crm/tasks';
import { query } from '@/lib/db';
import Communication from '@/components/admin/crm/Communication';
import { getSettings } from '@/lib/data';
import { publicContacts } from '@/lib/public-contacts';
import { formatBytes, formatDate, formatDateTime, whatsappLink } from '@/lib/format';
import { isLang, LANG_NAMES } from '@/lib/i18n';
import { BUDGET_RANGES, CONTACT_METHODS, labelOf } from '@/lib/options';
import type { InquiryFile } from '@/lib/types';

/**
 * GP-05 — one lead, in full.
 *
 * Everything known about a lead on one screen: who they are, what they asked for, where
 * they came from, how it was qualified, who owns it, what is scheduled next, and
 * everything that has happened to it. The GP-03 project-request page is replaced by this
 * one and forwards to it.
 *
 * Two habits run through the page.
 *
 * **Every claim is labelled with how it was obtained.** Attribution says whether the
 * website observed it or an administrator typed it. A notification says the mail server
 * accepted it, not that it arrived. A recorded phone call says it was recorded by hand.
 *
 * **Customer identity is marked `data-customer`**, which is what the screenshot mask in
 * the end-to-end tests redacts — so evidence can be captured from a real local database
 * without putting personal data in a PNG.
 */

export default async function LeadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    saved?: string;
    error?: string;
    stage?: string;
    // GP-07.3: carried back by `previewMessage` so the preview can be rendered server-side.
    compose?: string;
    template?: string;
    lang?: string;
    message?: string;
  }>;
}) {
  const admin = await requirePermission('leads.view');
  const { id } = await params;
  const { saved, error, stage: suggestedStage, ...composeParams } = await searchParams;
  const leadId = Number(id) || 0;

  const lead = await leadById(leadId);
  if (!lead) notFound();
  // Record-level reach, checked before anything about the lead is read into the page. A
  // lead outside this administrator's scope answers 404, the same as one that does not
  // exist, so the response does not confirm the record is there.
  if (!(await canReachLead(admin, leadId))) notFound();

  const [files, attribution, activity, tasks, notifications, owners, interest, dueDefault] = await Promise.all([
    query<InquiryFile>('SELECT * FROM inquiry_files WHERE inquiry_id = $1 ORDER BY id', [leadId]),
    attributionFor(leadId),
    activityFor(leadId),
    tasksFor(leadId),
    notificationsFor(leadId),
    assignableAdmins(),
    describeInterest(lead.interest_type, lead.interest_id),
    defaultDueAt(),
  ]);

  const stage = stageOf(lead.stage);
  const assessment = scoreOf(lead.qualification);
  const pending = tasks.filter((t) => t.status === 'pending');
  const done = tasks.filter((t) => t.status !== 'pending');
  const mailto = `mailto:${lead.email}?subject=${encodeURIComponent(`Your enquiry ${lead.ref_code}`)}`;

  // GP-07.3 — the send target and the business identity the template signs off with. The
  // name comes from the approved CMS settings, the same source the public policies use, so
  // a customer never receives a name the site does not show.
  const contacts = publicContacts(await getSettings());
  const composeLang = composeParams.lang === 'bn' ? 'bn' : 'en';
  const compose =
    composeParams.compose === '1' && composeParams.template
      ? { templateKey: composeParams.template, lang: composeLang, message: composeParams.message ?? '' }
      : undefined;
  const sendTarget = {
    inquiryId: lead.id,
    refCode: lead.ref_code,
    name: lead.name,
    email: lead.email,
    serviceTitle: lead.service_title || lead.interest_title || '',
    lang: isLang(lead.lang) ? lead.lang : 'en',
  };
  const businessName =
    (composeLang === 'bn' ? contacts.company_name_bn : contacts.company_name_en) || contacts.company_name_en || '';

  return (
    <>
      <p className="mb-3 text-[0.86rem]">
        <Link href="/admin/leads" className="text-muted hover:underline">
          ← All leads
        </Link>
      </p>

      {/* The header is hand-built rather than PageHeader, because a lead's identity is the
          reference plus its live position, and both belong on the same line. */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-display text-heading text-[1.45rem] leading-tight font-semibold">
            {lead.ref_code}
          </h1>
          <p className="text-muted mt-1 text-[0.92rem]" data-customer="true">
            {lead.name}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <StagePill stage={lead.stage} />
            <PriorityPill priority={lead.priority} />
            <IntentPill intent={lead.intent} />
            <SourcePill source={lead.source} />
            <span className="text-subtle text-[0.82rem]">
              Received {formatDateTime(lead.created_at)}
              {lead.stage_changed_at ? ` · stage set ${formatDateTime(lead.stage_changed_at)}` : ''}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={mailto} className="ad-btn ad-btn-ghost">
            Email
          </a>
          <a href={whatsappLink(lead.phone)} target="_blank" rel="noopener noreferrer" className="ad-btn ad-btn-ghost">
            WhatsApp
            <IconExternal size={12} />
          </a>
        </div>
      </div>

      <CrmFlash saved={saved} error={error} />

      {/* Opening an email client or WhatsApp proves nothing about whether a message was
          sent, so the panel says so and asks for the record separately. */}
      <InlineMessage tone="info" className="mb-5">
        Opening Email or WhatsApp does not record anything. Use <strong>Record what happened</strong> below once you
        have actually made contact.
      </InlineMessage>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* ============================== main ============================== */}
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Customer" />
            <dl className="grid gap-x-6 gap-y-2.5 px-5 py-4 text-[0.9rem] sm:grid-cols-[9rem_1fr]">
              <Row label="Name">{lead.name}</Row>
              <Row label="Email">
                <a href={mailto} className="text-signal-600 font-medium hover:underline">
                  {lead.email}
                </a>
              </Row>
              <Row label="Phone">
                <span className="inline-flex flex-wrap items-center gap-x-3">
                  {lead.phone}
                  <a
                    href={whatsappLink(lead.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-signal-600 inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    WhatsApp
                    <IconExternal size={12} />
                  </a>
                </span>
              </Row>
              <Row label="Prefers">{labelOf(CONTACT_METHODS, lead.contact_method)}</Row>
              <Row label="Site language" customer={false}>
                {isLang(lead.lang) ? LANG_NAMES[lead.lang] : lead.lang}
              </Row>
            </dl>
          </Panel>

          <Panel>
            <PanelHeader title="What they asked for" />
            <dl className="grid gap-x-6 gap-y-2.5 px-5 py-4 text-[0.9rem] sm:grid-cols-[9rem_1fr]">
              <Row label="Conversion intent" customer={false}>
                {intentLabel(lead.intent)}
              </Row>
              <Row label="Interested in" customer={false}>
                {interest ? (
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={interest.adminHref} className="text-signal-600 font-medium hover:underline">
                      {interest.title || lead.interest_title}
                    </Link>
                    <Pill tone="neutral">{interestKindLabel(lead.interest_type ?? '')}</Pill>
                    {interest.published ? null : <Pill tone="warning">No longer published</Pill>}
                  </span>
                ) : lead.interest_title ? (
                  <>
                    {lead.interest_title}
                    <span className="text-subtle"> (the record has since been removed)</span>
                  </>
                ) : (
                  <span className="text-subtle">Nothing specific</span>
                )}
              </Row>
              <Row label="Service chosen" customer={false}>
                {lead.service_title || <span className="text-subtle">—</span>}
              </Row>
              <Row label="Budget" customer={false}>
                {labelOf(BUDGET_RANGES, lead.budget_range) || <span className="text-subtle">Not given</span>}
              </Row>
              <Row label="Deadline" customer={false}>
                {formatDate(lead.deadline) || <span className="text-subtle">Not given</span>}
              </Row>
            </dl>
            <div style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
              <p className="text-subtle px-5 pt-3.5 text-[0.78rem] font-semibold tracking-wide uppercase">
                In their words
              </p>
              <p
                className="text-ink px-5 pt-1 pb-4 text-[0.93rem] leading-relaxed break-words whitespace-pre-wrap"
                data-customer="true"
              >
                {lead.description}
              </p>
            </div>
          </Panel>

          {/* --- qualification --------------------------------------------- */}
          <Panel>
            <PanelHeader
              title="Qualification"
              description={`${completeness(assessment)} · the score is computed from these answers and nothing else.`}
            />
            <div className="px-5 py-4">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <ScoreBadge score={lead.score} source={lead.score_source} size="large" />
                <CompletenessMeter completeness={assessment.completeness} />
                {lead.qualified_by_name ? (
                  <span className="text-subtle text-[0.82rem]">
                    Last assessed by {lead.qualified_by_name}
                    {lead.qualified_at ? ` · ${formatDateTime(lead.qualified_at)}` : ''}
                  </span>
                ) : null}
              </div>

              {/*
                Two separate cautions, deliberately not merged. The first is about how much
                was looked at; the second is about who decided the number. An overridden
                score does not raise completeness, because completeness is derived from the
                answers below and an override does not answer anything.
              */}
              {assessment.completeness.caution ? (
                <InlineMessage tone="warning" className="mb-4">
                  <strong>High score, limited assessment.</strong> {assessment.completeness.caution}
                </InlineMessage>
              ) : null}

              {lead.score_source === 'override' && lead.score_override_note ? (
                <InlineMessage tone="warning" className="mb-4">
                  <strong>Score set by hand.</strong> {lead.score_override_note} The assessment below is
                  unchanged by an override — it still shows {assessment.completeness.percent}% answered.
                </InlineMessage>
              ) : null}

              <form action={saveQualification} className="space-y-4">
                <input type="hidden" name="id" value={lead.id} />
                {CRITERIA.map((criterion) => {
                  const row = assessment.breakdown.find((b) => b.key === criterion.key);
                  return (
                    <div key={criterion.key}>
                      <label
                        htmlFor={`q-${criterion.key}`}
                        className="text-heading block text-[0.88rem] font-semibold"
                      >
                        {criterion.question}
                      </label>
                      <p className="text-subtle mt-0.5 text-[0.8rem]">
                        {criterion.rationale} Weight {criterion.weight}.
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <select
                          id={`q-${criterion.key}`}
                          name={criterion.key}
                          defaultValue={row?.answer ?? ''}
                          className="ad-input w-auto min-w-[14rem]"
                        >
                          <option value="">Not assessed</option>
                          {criterion.options.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <span className="text-subtle text-[0.82rem]">
                          {row?.earned === null || row?.earned === undefined
                            ? 'no points either way'
                            : `${row.earned} of ${criterion.weight}`}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <div>
                  <label htmlFor="qualification_note" className="text-heading block text-[0.88rem] font-semibold">
                    Internal qualification notes
                  </label>
                  <textarea
                    id="qualification_note"
                    name="qualification_note"
                    rows={4}
                    defaultValue={lead.qualification_note}
                    placeholder="What you learned, what is still unknown, what would change the answer…"
                    className="ad-input mt-1.5 resize-y"
                  />
                </div>

                <p className="text-subtle text-[0.82rem]">
                  An unanswered question is left out of the calculation rather than scored zero, so a partly assessed
                  lead is not made to look like a poor one. Because of that, the score is shown with how much of the
                  assessment it rests on — {assessment.completeness.label.toLowerCase()} — and the two are separate
                  numbers on purpose. The bands (0–39, 40–69, 70–100) are working defaults, not conversion
                  probabilities, and a low score never disqualifies a lead by itself.
                </p>

                <button type="submit" className="ad-btn ad-btn-primary">
                  Save qualification
                </button>
              </form>

              <details className="mt-5">
                <summary className="text-signal-600 cursor-pointer text-[0.86rem] font-semibold">
                  Set the score by hand instead
                </summary>
                <form action={overrideScore} className="mt-3 flex flex-wrap items-end gap-2.5">
                  <input type="hidden" name="id" value={lead.id} />
                  <div>
                    <label htmlFor="override-score" className="text-subtle block text-[0.78rem] font-semibold">
                      Score (0–100)
                    </label>
                    <input
                      id="override-score"
                      name="score"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={lead.score ?? ''}
                      className="ad-input mt-1 w-24"
                    />
                  </div>
                  <div className="min-w-[14rem] flex-1">
                    <label htmlFor="override-reason" className="text-subtle block text-[0.78rem] font-semibold">
                      Why (required, kept on the record)
                    </label>
                    <input id="override-reason" name="reason" type="text" className="ad-input mt-1" />
                  </div>
                  <button type="submit" className="ad-btn ad-btn-ghost">
                    Override
                  </button>
                </form>
              </details>
            </div>
          </Panel>

          {/* --- follow-ups ------------------------------------------------- */}
          <Panel className="overflow-hidden">
            <PanelHeader
              title="Follow-ups"
              description="In-app reminders. Nothing is emailed or messaged automatically — this website has no background scheduler."
            />

            {pending.length === 0 ? (
              <p className="text-muted px-5 py-4 text-[0.9rem]">Nothing scheduled.</p>
            ) : (
              <ul>
                {pending.map((task) => (
                  <li key={task.id} className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="text-heading text-[0.92rem] font-semibold">{task.title}</span>
                      <Pill tone={task.is_overdue ? 'danger' : task.is_due_today ? 'warning' : 'neutral'}>
                        {task.is_overdue ? 'Overdue' : task.is_due_today ? 'Due today' : 'Scheduled'}
                      </Pill>
                    </div>
                    <p className="text-muted mt-0.5 text-[0.84rem]">
                      {formatDateTime(task.due_at)} · {channelLabel(task.channel)} ·{' '}
                      {task.assigned_name ?? 'nobody in particular'}
                    </p>
                    {task.note ? <p className="text-ink mt-1 text-[0.86rem] whitespace-pre-wrap">{task.note}</p> : null}

                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <form action={completeTask} className="space-y-2">
                        <input type="hidden" name="task_id" value={task.id} />
                        <label htmlFor={`outcome-${task.id}`} className="text-subtle block text-[0.78rem] font-semibold">
                          What happened
                        </label>
                        <input id={`outcome-${task.id}`} name="outcome" type="text" className="ad-input" />
                        {/* Complete-and-schedule-next in one step: "what happened and what
                            next" is one decision, and splitting it is how follow-ups stop. */}
                        <label htmlFor={`next-${task.id}`} className="text-subtle block text-[0.78rem] font-semibold">
                          Next follow-up (optional)
                        </label>
                        <input
                          id={`next-${task.id}`}
                          name="next_title"
                          type="text"
                          placeholder="e.g. Call again about the quotation"
                          className="ad-input"
                        />
                        <input name="next_due_at" type="datetime-local" defaultValue={dueDefault} className="ad-input" />
                        <button type="submit" className="ad-btn ad-btn-primary">
                          Mark done
                        </button>
                      </form>

                      <div className="space-y-3">
                        <form action={rescheduleTask} className="space-y-2">
                          <input type="hidden" name="task_id" value={task.id} />
                          <label htmlFor={`due-${task.id}`} className="text-subtle block text-[0.78rem] font-semibold">
                            Move it to
                          </label>
                          <input
                            id={`due-${task.id}`}
                            name="due_at"
                            type="datetime-local"
                            defaultValue={dueDefault}
                            className="ad-input"
                          />
                          <button type="submit" className="ad-btn ad-btn-ghost">
                            Reschedule
                          </button>
                        </form>
                        <form action={cancelTask} className="space-y-2">
                          <input type="hidden" name="task_id" value={task.id} />
                          <label htmlFor={`cancel-${task.id}`} className="text-subtle block text-[0.78rem] font-semibold">
                            Cancel it because
                          </label>
                          <input id={`cancel-${task.id}`} name="reason" type="text" className="ad-input" />
                          <button type="submit" className="ad-btn ad-btn-ghost">
                            Cancel follow-up
                          </button>
                        </form>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form action={createTask} className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
              <input type="hidden" name="inquiry_id" value={lead.id} />
              <p className="text-heading mb-2.5 text-[0.88rem] font-semibold">Schedule a follow-up</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="task-title" className="text-subtle block text-[0.78rem] font-semibold">
                    What needs doing
                  </label>
                  <input id="task-title" name="title" type="text" required className="ad-input mt-1" />
                </div>
                <div>
                  <label htmlFor="task-due" className="text-subtle block text-[0.78rem] font-semibold">
                    When (Asia/Dhaka)
                  </label>
                  <input
                    id="task-due"
                    name="due_at"
                    type="datetime-local"
                    defaultValue={dueDefault}
                    required
                    className="ad-input mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="task-channel" className="text-subtle block text-[0.78rem] font-semibold">
                    How
                  </label>
                  <select id="task-channel" name="channel" defaultValue="phone" className="ad-input mt-1">
                    {TASK_CHANNELS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="task-priority" className="text-subtle block text-[0.78rem] font-semibold">
                    Priority
                  </label>
                  <select id="task-priority" name="priority" defaultValue={lead.priority} className="ad-input mt-1">
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="task-owner" className="text-subtle block text-[0.78rem] font-semibold">
                    Whose job
                  </label>
                  <select id="task-owner" name="assigned_to" defaultValue={String(admin.id)} className="ad-input mt-1">
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="task-note" className="text-subtle block text-[0.78rem] font-semibold">
                    Anything to remember
                  </label>
                  <textarea id="task-note" name="note" rows={2} className="ad-input mt-1 resize-y" />
                </div>
              </div>
              <button type="submit" className="ad-btn ad-btn-primary mt-3">
                Schedule it
              </button>
            </form>

            {done.length > 0 ? (
              <details className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                <summary className="text-signal-600 cursor-pointer text-[0.86rem] font-semibold">
                  {done.length} closed follow-up{done.length === 1 ? '' : 's'}
                </summary>
                <ul className="mt-3 space-y-2.5">
                  {done.map((task) => (
                    <li key={task.id} className="text-[0.86rem]">
                      <span className="text-heading font-medium">{task.title}</span>
                      <span className="text-subtle">
                        {' '}
                        · {task.status === 'completed' ? 'done' : 'cancelled'} ·{' '}
                        {formatDateTime(task.completed_at ?? task.due_at)}
                      </span>
                      {task.outcome ? <p className="text-muted mt-0.5">{task.outcome}</p> : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Panel>

          {/* --- attachments ------------------------------------------------ */}
          <Panel className="overflow-hidden">
            <PanelHeader
              title="Attached files"
              description={files.length === 0 ? undefined : 'Downloads stay private to signed-in administrators.'}
            />
            {files.length === 0 ? (
              <p className="text-muted px-5 py-4 text-[0.9rem]">No files were attached.</p>
            ) : (
              <ul>
                {files.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-4 px-5 py-3 text-[0.9rem]"
                    style={{ borderTop: '1px solid var(--rb-ad-line)' }}
                  >
                    <span className="text-ink flex min-w-0 items-center gap-2">
                      <IconFile size={14} className="text-subtle shrink-0" />
                      <span className="truncate" data-customer="true">
                        {file.original_name}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-4">
                      <span className="text-subtle text-[0.8rem]">{formatBytes(file.size_bytes)}</span>
                      <a href={`/api/admin/files/${file.id}`} className="text-signal-600 font-semibold hover:underline">
                        Download
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* --- communication ---------------------------------------------- */}
          <Communication
            identity={admin}
            target={sendTarget}
            businessName={businessName}
            compose={compose}
          />

          {/* --- timeline --------------------------------------------------- */}
          <Panel className="overflow-hidden">
            <PanelHeader
              title="History"
              description="Everything that has happened to this lead, newest first. Entries are never edited or removed."
            />
            <Timeline items={activity} />
          </Panel>
        </div>

        {/* ============================== aside ============================= */}
        <div className="space-y-5">
          {/* --- stage ------------------------------------------------------ */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Pipeline stage</h2>
            <p className="text-muted mt-1.5 text-[0.86rem]">{stage.meaning}</p>
            {lead.closed_reason ? (
              <p className="text-ink mt-2 text-[0.86rem]">
                <span className="text-subtle">Reason recorded: </span>
                {lead.closed_reason}
              </p>
            ) : null}
            <form action={changeStage} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={lead.id} />
              <label htmlFor="stage" className="sr-only">
                Move to stage
              </label>
              <select id="stage" name="stage" defaultValue={suggestedStage ?? ''} className="ad-input">
                <option value="" disabled>
                  Move to…
                </option>
                {SELECTABLE_STAGES.filter((s) => s.value !== lead.stage).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <label htmlFor="reason" className="text-subtle block text-[0.78rem] font-semibold">
                Reason — required for On hold, Lost and Disqualified
              </label>
              <input id="reason" name="reason" type="text" className="ad-input" />
              <button type="submit" className="ad-btn ad-btn-primary w-full">
                Change stage
              </button>
            </form>
            <p className="text-subtle mt-2.5 text-[0.8rem]">
              Converted records that the customer agreed to go ahead. It is not a payment, and nothing financial is
              created by it.
            </p>
          </Panel>

          {/* --- ownership -------------------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Owner</h2>
            <p className="text-muted mt-1.5 text-[0.86rem]">
              {lead.assigned_name ? (
                <>
                  {lead.assigned_name}
                  {lead.assigned_at ? ` since ${formatDate(lead.assigned_at)}` : ''}
                </>
              ) : (
                'Nobody yet.'
              )}
            </p>
            <form action={assignLead} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={lead.id} />
              <label htmlFor="assigned_to" className="sr-only">
                Assign to
              </label>
              <select id="assigned_to" name="assigned_to" defaultValue={lead.assigned_to ?? ''} className="ad-input">
                <option value="">Unassigned</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.open_leads} open)
                  </option>
                ))}
              </select>
              <button type="submit" className="ad-btn ad-btn-ghost w-full">
                Save owner
              </button>
            </form>
            <p className="text-subtle mt-2.5 text-[0.8rem]">
              Assignment says who is working the lead. It is not, by itself, a grant of wider authority. Since GP-07.4
              each role carries a lead scope — their own leads, their own plus unassigned, or all of them — so who can
              open this record is decided by that scope and enforced on the server, not by this field alone.
            </p>
          </Panel>

          {/* --- priority --------------------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Priority</h2>
            <form action={setPriority} className="mt-3 flex items-center gap-2">
              <input type="hidden" name="id" value={lead.id} />
              <label htmlFor="priority" className="sr-only">
                Priority
              </label>
              <select id="priority" name="priority" defaultValue={lead.priority} className="ad-input">
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="ad-btn ad-btn-ghost shrink-0">
                Set
              </button>
            </form>
            {assessment.score !== null ? (
              <p className="text-subtle mt-2 text-[0.8rem]">
                The assessment suggests {assessment.score >= 70 ? 'High' : assessment.score < 40 ? 'Low' : 'Normal'}.
                It is only a suggestion — nothing changes your setting.
              </p>
            ) : null}
          </Panel>

          {/* --- record what happened --------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Record what happened</h2>
            <form action={recordContact} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={lead.id} />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="contact-kind" className="text-subtle block text-[0.78rem] font-semibold">
                    What
                  </label>
                  <select id="contact-kind" name="kind" defaultValue="attempt" className="ad-input mt-1">
                    <option value="attempt">I contacted them</option>
                    <option value="response">They replied</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="contact-channel" className="text-subtle block text-[0.78rem] font-semibold">
                    How
                  </label>
                  <select id="contact-channel" name="channel" defaultValue="phone" className="ad-input mt-1">
                    {TASK_CHANNELS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <textarea name="note" rows={2} placeholder="What was said" className="ad-input resize-y" />
              <button type="submit" className="ad-btn ad-btn-ghost w-full">
                Record it
              </button>
            </form>
            <p className="text-subtle mt-2 text-[0.8rem]">
              Saved as your account of what happened, marked as recorded by hand. The website cannot verify a call or a
              WhatsApp message, so it does not pretend to.
            </p>

            <form action={recordQuotation} className="mt-4 space-y-2.5" style={{ borderTop: '1px solid var(--rb-ad-line)', paddingTop: '0.9rem' }}>
              <input type="hidden" name="id" value={lead.id} />
              <label htmlFor="quote-note" className="text-heading block text-[0.86rem] font-semibold">
                Quotation discussed
              </label>
              <textarea
                id="quote-note"
                name="note"
                rows={2}
                placeholder="Scope and price as discussed"
                className="ad-input resize-y"
              />
              <label className="text-muted flex items-center gap-2 text-[0.84rem]">
                <input type="checkbox" name="move" defaultChecked className="h-4 w-4 accent-[var(--rb-accent)]" />
                Also move the lead to Proposal
              </label>
              <button type="submit" className="ad-btn ad-btn-ghost w-full">
                Record the quotation
              </button>
            </form>
            <p className="text-subtle mt-2 text-[0.8rem]">
              A note on the record. No quotation document is generated and nothing is sent.
            </p>
          </Panel>

          {/* --- note ------------------------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Add a note</h2>
            <form action={addNote} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={lead.id} />
              <label htmlFor="note" className="sr-only">
                Note
              </label>
              <textarea id="note" name="note" rows={4} className="ad-input resize-y" />
              <button type="submit" className="ad-btn ad-btn-ghost w-full">
                Add to the history
              </button>
            </form>
            {lead.admin_note ? (
              <div className="mt-4" style={{ borderTop: '1px solid var(--rb-ad-line)', paddingTop: '0.9rem' }}>
                <p className="text-subtle text-[0.78rem] font-semibold tracking-wide uppercase">
                  Note from before the CRM
                </p>
                <p className="text-ink mt-1 text-[0.86rem] whitespace-pre-wrap">{lead.admin_note}</p>
                <p className="text-subtle mt-1.5 text-[0.78rem]">
                  Kept as it was, and also copied into the history. New notes go to the history.
                </p>
              </div>
            ) : null}
          </Panel>

          {/* --- attribution ------------------------------------------------ */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Where this lead came from</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ProvenancePill provenance={attribution?.provenance ?? 'unknown'} />
              <SourcePill source={lead.source} />
            </div>
            {attribution ? (
              <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-[0.84rem] sm:grid-cols-[7rem_1fr]">
                {UTM_KEYS.map((key) => (
                  <div key={key} className="contents">
                    <dt className="text-subtle">{key.replace('utm_', '')}</dt>
                    <dd className="text-ink break-words">{attribution[key] || '—'}</dd>
                  </div>
                ))}
                <div className="contents">
                  <dt className="text-subtle">referrer</dt>
                  <dd className="text-ink break-words">{attribution.referrer_host || '—'}</dd>
                </div>
                <div className="contents">
                  <dt className="text-subtle">landed on</dt>
                  <dd className="text-ink break-words">{attribution.landing_path || '—'}</dd>
                </div>
                <div className="contents">
                  <dt className="text-subtle">submitted from</dt>
                  <dd className="text-ink break-words">{attribution.submit_path || '—'}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-muted mt-2 text-[0.86rem]">
                Nothing was captured for this lead. That is not the same as direct traffic — it is unknown.
              </p>
            )}
            {lead.source_detail ? <p className="text-subtle mt-2 text-[0.82rem]">{lead.source_detail}</p> : null}

            <details className="mt-3">
              <summary className="text-signal-600 cursor-pointer text-[0.86rem] font-semibold">
                Record the source by hand
              </summary>
              <form action={setLeadSource} className="mt-2.5 space-y-2">
                <input type="hidden" name="id" value={lead.id} />
                <input name="utm_source" type="text" placeholder="Source, e.g. facebook" className="ad-input" />
                <input name="utm_medium" type="text" placeholder="Medium, e.g. cpc or referral" className="ad-input" />
                <input name="utm_campaign" type="text" placeholder="Campaign name" className="ad-input" />
                <input name="source_detail" type="text" placeholder="How you know, in a few words" className="ad-input" />
                <button type="submit" className="ad-btn ad-btn-ghost w-full">
                  Save as entered by hand
                </button>
              </form>
              <p className="text-subtle mt-2 text-[0.8rem]">
                Stored as <em>entered by an administrator</em>, and kept apart from what the website observed in every
                campaign report.
              </p>
            </details>
          </Panel>

          {/* --- notifications ---------------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Notifications</h2>
            {notifications.length === 0 ? (
              <p className="text-muted mt-2 text-[0.86rem]">
                No notification was recorded for this lead. Leads received before GP-05 have no record either way.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {notifications.map((row) => (
                  <li key={row.id} className="text-[0.84rem]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-heading font-medium">{NOTIFICATION_TYPE_LABELS[row.type] ?? row.type}</span>
                      <Pill tone={NOTIFICATION_STATUS_TONE[row.status] ?? 'neutral'}>
                        {NOTIFICATION_STATUS_LABELS[row.status] ?? row.status}
                      </Pill>
                    </div>
                    <p className="text-subtle mt-0.5">
                      {formatDateTime(row.attempted_at)}
                      {row.attempts > 1 ? ` · ${row.attempts} attempts` : ''}
                      {row.failure_category ? ` · ${row.failure_category.replace(/_/g, ' ')}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-subtle mt-2.5 text-[0.8rem]">
              &ldquo;Accepted by the mail server&rdquo; is the last thing this website can observe. It is not proof the
              message reached an inbox; there is no bounce or read tracking.
            </p>
          </Panel>

          {/* --- deletion --------------------------------------------------- */}
          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Delete this lead</h2>
            <p className="text-muted mt-1.5 text-[0.86rem]">
              Removes the enquiry, its uploaded files, its history, its follow-ups and its attribution, permanently. Use
              it when a customer asks for their data to be deleted.
            </p>
            <form action={deleteInquiry} className="mt-3">
              <input type="hidden" name="id" value={lead.id} />
              <DeleteButton
                label="Delete lead"
                title={`Delete lead ${lead.ref_code}?`}
                confirmText="The enquiry, every file attached to it and its whole history are deleted permanently. This cannot be undone."
                confirmWord="delete"
              />
            </form>
          </Panel>
        </div>
      </div>
    </>
  );
}

/** One `dt`/`dd` pair. Customer fields carry `data-customer` for the screenshot mask. */
function Row({ label, children, customer = true }: { label: string; children: React.ReactNode; customer?: boolean }) {
  return (
    <div className="contents">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink break-words" data-customer={customer ? 'true' : undefined}>
        {children}
      </dd>
    </div>
  );
}
