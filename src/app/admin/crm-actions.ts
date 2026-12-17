'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { recordLeadEvent } from '@/lib/analytics/record';
import { deliverLeadEvent, storedConsentForLead } from '@/lib/marketing/transport';
import { notify } from '@/lib/comms/notifications';
import { assertPermission } from '@/lib/access/guard';
import { leadScopeClause, type AdminIdentity } from '@/lib/access/session';
import type { PermissionKey } from '@/lib/access/permissions';
import { queryOne, transaction } from '@/lib/db';
import { recordActivity, type ActivityType } from '@/lib/crm/activity';
import { cleanUtm, PROVENANCE_LABELS, sourceFor } from '@/lib/crm/attribution';
import { REFRESH_NEXT_FOLLOW_UP } from '@/lib/crm/leads';
import {
  checkTransition,
  isPriority,
  isStage,
  legacyStatusFor,
  priorityLabel,
  stageLabel,
  stampsFor,
} from '@/lib/crm/lifecycle';
import { cleanAnswers, score as scoreOf, suggestedPriority } from '@/lib/crm/scoring';
import { channelLabel, isTaskChannel, parseDueAt } from '@/lib/crm/tasks';

/**
 * GP-05 — every write the CRM makes.
 *
 * Four rules hold for all of them, and they are the reason this file exists rather than
 * the mutations living in the pages:
 *
 * 1. **An authorization check first, always.** Every function begins with one. A server
 *    action is a public HTTP endpoint — being reachable only from an admin page is not
 *    authorisation. Since GP-07.4 the check is two-part: the functional permission, and
 *    whether this administrator may reach *this lead*. Both are decided server-side, and
 *    the lead is loaded through the scope clause so an out-of-reach record behaves exactly
 *    like one that does not exist.
 * 2. **One transaction per change, including its history.** A stage change and the
 *    timeline entry recording it are written together or not at all, so the history can
 *    never disagree with the lead.
 * 3. **The lead is read inside the transaction.** Every one of these actions needs to
 *    know the current state to decide what it is doing — which stage it is leaving, who
 *    the lead was assigned to before. Reading it first and then writing would be a race
 *    between two administrators working the same lead.
 * 4. **An error goes back as a message, not an exception.** The owner sees "say why this
 *    lead is lost", never a stack trace, and never a database message.
 */

const back = (id: number, params: Record<string, string> = {}) => {
  const search = new URLSearchParams(params).toString();
  return `/admin/leads/${id}${search ? `?${search}` : ''}`;
};

/**
 * Sends the owner back to the lead with a readable message.
 *
 * Declared as a function rather than an arrow so TypeScript treats it as never-returning:
 * every `if (!valid) fail(...)` below then narrows the value it just checked, which is
 * what makes the validation above each write actually protect the write.
 */
function fail(id: number, message: string): never {
  redirect(back(id, { error: message }));
}

const idOf = (form: FormData, field = 'id') => Number(form.get(field)) || 0;
const text = (form: FormData, field: string, max = 2000) =>
  String(form.get(field) ?? '')
    .trim()
    .slice(0, max);

/** Refreshes the admin shell (badge counts) and the lead's own page. */
function revalidateLead(id: number) {
  revalidatePath('/admin', 'layout');
  revalidatePath(`/admin/leads/${id}`);
}

type LeadState = {
  id: number;
  ref_code: string;
  stage: string;
  priority: string;
  assigned_to: number | null;
  assigned_name: string | null;
  score: number | null;
};

/**
 * The single entry point for a lead-bearing write: permission, then reach, then state.
 *
 * The scope clause is part of the SELECT rather than a check on the row afterwards. A lead
 * this administrator may not reach is not returned at all, so every caller's "that lead no
 * longer exists" branch covers both cases with one message that reveals nothing about
 * whether the record is there.
 */
async function requireLead(
  id: number,
  permission: PermissionKey = 'leads.edit',
): Promise<{ admin: AdminIdentity; lead: LeadState }> {
  const admin = await assertPermission(permission);
  const scope = leadScopeClause(admin, 'i', 2);
  const lead = await queryOne<LeadState>(
    `SELECT i.id, i.ref_code, i.stage, i.priority, i.assigned_to, a.name AS assigned_name, i.score
       FROM inquiries i LEFT JOIN admins a ON a.id = i.assigned_to
      WHERE i.id = $1 AND ${scope.sql}`,
    [id, ...scope.values],
  );
  if (!lead) redirect('/admin/leads?error=That%20lead%20no%20longer%20exists');
  return { admin, lead };
}

/**
 * The same two checks for a follow-up, which is reached by its own id.
 *
 * A task id is as guessable as a lead id, so the lead behind it is resolved through the
 * scope clause before anything is written. Without this, a restricted operator could close
 * or reschedule another administrator's follow-up by posting its number.
 */
async function requireTaskLead(
  taskId: number,
  permission: PermissionKey = 'leads.edit',
): Promise<{ admin: AdminIdentity; inquiryId: number }> {
  const admin = await assertPermission(permission);
  const scope = leadScopeClause(admin, 'i', 2);
  const row = await queryOne<{ inquiry_id: number }>(
    `SELECT t.inquiry_id
       FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
      WHERE t.id = $1 AND ${scope.sql}`,
    [taskId, ...scope.values],
  );
  if (!row) redirect('/admin/leads/follow-ups?error=That%20follow-up%20no%20longer%20exists');
  return { admin, inquiryId: row.inquiry_id };
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

export async function changeStage(form: FormData) {
  const id = idOf(form);
  const { admin, lead } = await requireLead(id);
  const to = String(form.get('stage') ?? '');
  const reason = text(form, 'reason', 500);

  if (!isStage(to)) fail(id, 'That is not a stage this system knows.');
  const check = checkTransition(lead.stage, to, reason);
  if (!check.ok) fail(id, check.error);

  const stamps = stampsFor(to);

  await transaction(async (db) => {
    // COALESCE on each milestone: a lead that passes through "qualified" twice keeps the
    // date it first got there, so every duration measured from it stays true.
    await db.query(
      `UPDATE inquiries
          SET stage = $1,
              status = $2,
              stage_changed_at = now(),
              closed_reason = CASE WHEN $3 = '' THEN closed_reason ELSE $3 END,
              first_contacted_at = CASE WHEN $4 THEN COALESCE(first_contacted_at, now()) ELSE first_contacted_at END,
              qualified_at       = CASE WHEN $5 THEN COALESCE(qualified_at, now())       ELSE qualified_at END,
              converted_at       = CASE WHEN $6 THEN COALESCE(converted_at, now())       ELSE converted_at END,
              closed_at          = CASE WHEN $7 THEN now() ELSE NULL END,
              updated_at = now()
        WHERE id = $8`,
      [
        to,
        legacyStatusFor(to),
        reason,
        stamps.first_contacted_at,
        stamps.qualified_at,
        stamps.converted_at,
        stamps.closed_at,
        id,
      ],
    );

    const detail = {
      from: lead.stage,
      from_label: stageLabel(lead.stage),
      to,
      to_label: stageLabel(to),
      reason,
    };
    await recordActivity({ inquiryId: id, type: 'stage_changed', actor: admin, detail }, db);

    // A second, specific entry for the events the owner scans the timeline for. Without
    // it, "when did this convert?" means reading every stage change.
    const extra: ActivityType | null = check.reopening
      ? 'reopened'
      : to === 'converted'
        ? 'converted'
        : stampsFor(to).closed_at
          ? 'closed'
          : null;
    if (extra) await recordActivity({ inquiryId: id, type: extra, actor: admin, note: reason, detail }, db);
  });

  /**
   * GP-06.2 — the lifecycle events the funnel reads.
   *
   * Outside the transaction and after it, because the stage change is the fact and the
   * analytics row is a copy of it: a failure to write the copy must not roll back the
   * change the administrator just made. Recorded only for a lead that has a consented
   * visitor behind it, and idempotent on the lead id, so passing through 'qualified' twice
   * still counts once.
   */
  if (stamps.qualified_at) await recordLeadEvent('lead_qualified', id).catch(() => false);
  if (stamps.converted_at) await recordLeadEvent('lead_converted', id).catch(() => false);

  /**
   * GP-06.3 — server-side delivery of an administrator's lifecycle decision.
   *
   * The permission consulted is the visitor's, read from their stored receipt, not the
   * administrator's own cookie. A lead whose visitor refused marketing, or withdrew it
   * later, produces a recorded 'skipped' outcome and no request.
   */
  if (stamps.qualified_at || stamps.converted_at) {
    const consent = await storedConsentForLead(id).catch(() => null);
    if (consent) {
      if (stamps.qualified_at) {
        await deliverLeadEvent('lead_qualified', id, consent, { maxAttempts: 1 }).catch(() => []);
      }
      if (stamps.converted_at) {
        await deliverLeadEvent('lead_converted', id, consent, { maxAttempts: 1 }).catch(() => []);
      }
    }
  }

  revalidateLead(id);
  redirect(back(id, { saved: `Moved to ${stageLabel(to)}` }));
}

export async function setPriority(form: FormData) {
  const id = idOf(form);
  const { admin, lead } = await requireLead(id);
  const to = String(form.get('priority') ?? '');
  if (!isPriority(to)) fail(id, 'That is not a priority this system knows.');
  if (to === lead.priority) redirect(back(id));

  await transaction(async (db) => {
    await db.query('UPDATE inquiries SET priority = $1, updated_at = now() WHERE id = $2', [to, id]);
    await recordActivity(
      {
        inquiryId: id,
        type: 'priority_changed',
        actor: admin,
        detail: { from: lead.priority, from_label: priorityLabel(lead.priority), to, to_label: priorityLabel(to) },
      },
      db,
    );
  });

  revalidateLead(id);
  redirect(back(id, { saved: `Priority set to ${priorityLabel(to)}` }));
}

// ---------------------------------------------------------------------------
// Ownership
// ---------------------------------------------------------------------------

/**
 * Assigns or unassigns a lead.
 *
 * Assignment is a working arrangement, and since GP-07.4 it also interacts with record-level
 * access: a role whose lead scope is "their own" sees only the leads assigned to them, and
 * that restriction is applied inside the query (`leadScopeClause`), not after it. What
 * assignment never does is widen authority — being handed a lead grants nothing beyond the
 * permissions the role already carries, which `tests/security/gp07-authorization.test.ts`
 * asserts directly.
 *
 * GP-07.3: the new assignee is told in the notification centre. The notification is
 * addressed to that one administrator, carries no customer detail beyond the reference, and
 * is deduplicated per lead and assignee so a reassignment back and forth does not pile up.
 */
export async function assignLead(form: FormData) {
  const id = idOf(form);
  const { admin, lead } = await requireLead(id, 'leads.assign');
  const raw = String(form.get('assigned_to') ?? '');
  const toId = raw === '' ? null : Number(raw) || 0;

  if (toId !== null) {
    const exists = await queryOne<{ id: number; name: string }>('SELECT id, name FROM admins WHERE id = $1', [toId]);
    if (!exists) fail(id, 'That administrator account does not exist.');
    if (toId === lead.assigned_to) redirect(back(id));

    await transaction(async (db) => {
      await db.query('UPDATE inquiries SET assigned_to = $1, assigned_at = now(), updated_at = now() WHERE id = $2', [toId, id]);
      await recordActivity(
        {
          inquiryId: id,
          type: 'assigned',
          actor: admin,
          detail: { to_id: toId, to_name: exists.name, from_id: lead.assigned_to, from_name: lead.assigned_name ?? '' },
        },
        db,
      );
    });
    await notify({
      kind: 'lead_assigned',
      title: `${lead.ref_code} is now yours`,
      body: `Assigned by ${admin.name}.`,
      link: `/admin/leads/${id}`,
      resourceType: 'lead',
      resourceId: String(id),
      recipientAdminId: toId,
      dedupeKey: `lead_assigned:${id}:${toId}`,
    });
    revalidateLead(id);
    redirect(back(id, { saved: `Assigned to ${exists.name}` }));
  }

  if (lead.assigned_to === null) redirect(back(id));
  await transaction(async (db) => {
    await db.query('UPDATE inquiries SET assigned_to = NULL, assigned_at = NULL, updated_at = now() WHERE id = $1', [id]);
    await recordActivity(
      {
        inquiryId: id,
        type: 'unassigned',
        actor: admin,
        detail: { from_id: lead.assigned_to, from_name: lead.assigned_name ?? '' },
      },
      db,
    );
  });
  revalidateLead(id);
  redirect(back(id, { saved: 'Returned to the unassigned queue' }));
}

// ---------------------------------------------------------------------------
// Qualification
// ---------------------------------------------------------------------------

/**
 * Saves the seven answers and the score they produce.
 *
 * The score is computed here, from the answers, and never accepted from the form: a score
 * that could be posted directly would be a number with no working behind it. An override
 * is a separate action with a separate column and a mandatory reason, so the two can
 * always be told apart.
 */
export async function saveQualification(form: FormData) {
  const id = idOf(form);
  const { admin } = await requireLead(id, 'leads.qualify');

  const answers = cleanAnswers(Object.fromEntries(form.entries()));
  const note = text(form, 'qualification_note', 4000);
  const result = scoreOf(answers);

  await transaction(async (db) => {
    await db.query(
      `UPDATE inquiries
          SET qualification = $1::jsonb,
              qualification_note = $2,
              -- Both uses carry the same cast. Without it Postgres deduces the parameter's
              -- type from the first use (smallint, from the column) and from the second
              -- (integer, from the CASE) and refuses the statement outright.
              score = $3::smallint,
              score_source = CASE WHEN $3::smallint IS NULL THEN NULL ELSE 'model' END,
              score_override_note = '',
              qualified_by = $4,
              updated_at = now()
        WHERE id = $5`,
      [JSON.stringify(answers), note, result.score, admin.id, id],
    );
    await recordActivity(
      {
        inquiryId: id,
        type: 'qualification_updated',
        actor: admin,
        note,
        detail: {
          score: result.score,
          answered: result.answered,
          of: result.total,
          // How much of the assessment the score rested on at the time, so the history
          // answers "what did we actually know then" and not only "what did it score".
          completeness_percent: result.completeness.percent,
          assessment_state: result.completeness.state,
          band: result.band?.label ?? null,
          suggested_priority: suggestedPriority(result),
        },
      },
      db,
    );
  });

  revalidateLead(id);
  redirect(back(id, { saved: result.score === null ? 'Qualification cleared' : `Score ${result.score}` }));
}

/** Replaces the computed score with the owner's own figure. The reason is required. */
export async function overrideScore(form: FormData) {
  const id = idOf(form);
  const { admin } = await requireLead(id, 'leads.qualify');
  const raw = String(form.get('score') ?? '').trim();
  const reason = text(form, 'reason', 500);

  if (!/^\d{1,3}$/.test(raw) || Number(raw) > 100) fail(id, 'A score is a whole number from 0 to 100.');
  if (reason.length < 3) fail(id, 'Say briefly why you are overriding the score.');

  await transaction(async (db) => {
    // `qualification` is deliberately not touched. An override replaces the conclusion, not
    // the evidence: the answers stay exactly as they were, which is what keeps assessment
    // completeness honest — overriding a score can never make a lead look better assessed.
    const current = await db.query<{ qualification: Record<string, unknown> }>(
      `UPDATE inquiries
          SET score = $1, score_source = 'override', score_override_note = $2,
              qualified_by = $3, updated_at = now()
        WHERE id = $4
        RETURNING qualification`,
      [Number(raw), reason, admin.id, id],
    );
    const evidence = scoreOf(current.rows[0]?.qualification ?? {});
    await recordActivity(
      {
        inquiryId: id,
        type: 'qualification_updated',
        actor: admin,
        note: reason,
        detail: {
          score: Number(raw),
          override: true,
          model_score: evidence.score,
          completeness_percent: evidence.completeness.percent,
          assessment_state: evidence.completeness.state,
        },
      },
      db,
    );
  });

  revalidateLead(id);
  redirect(back(id, { saved: `Score overridden to ${Number(raw)}` }));
}

// ---------------------------------------------------------------------------
// Notes and recorded communication
// ---------------------------------------------------------------------------

export async function addNote(form: FormData) {
  const id = idOf(form);
  const { admin } = await requireLead(id);
  const note = text(form, 'note', 5000);
  if (note.length < 2) fail(id, 'Write the note before saving it.');

  await recordActivity({ inquiryId: id, type: 'note_added', actor: admin, manual: true, note });
  revalidateLead(id);
  redirect(back(id, { saved: 'Note added' }));
}

/**
 * Records a contact attempt or a reply, as asserted by an administrator.
 *
 * Nothing here sends anything. Opening WhatsApp or a mail client is not evidence that a
 * message was sent, so the panel never marks a lead contacted because a link was clicked
 * — the administrator says what actually happened, and the timeline records it as their
 * assertion rather than as a system event.
 *
 * Moving a lead out of "new" is the one side effect, because a lead that has been phoned
 * is by definition no longer untouched. It is skipped for any later stage, so recording a
 * call on a lead in negotiation does not drag it backwards.
 */
export async function recordContact(form: FormData) {
  const id = idOf(form);
  const { admin, lead } = await requireLead(id, 'comms.log');
  const kind = String(form.get('kind') ?? '');
  const channel = String(form.get('channel') ?? 'other');
  const note = text(form, 'note', 2000);

  if (kind !== 'attempt' && kind !== 'response') fail(id, 'Choose whether you contacted them or they replied.');
  if (!isTaskChannel(channel)) fail(id, 'Choose how the contact happened.');

  const advance = lead.stage === 'new';

  await transaction(async (db) => {
    await db.query(
      `UPDATE inquiries
          SET first_contacted_at = COALESCE(first_contacted_at, now()),
              stage = CASE WHEN $1 THEN 'contacted' ELSE stage END,
              status = CASE WHEN $1 THEN 'in_review' ELSE status END,
              stage_changed_at = CASE WHEN $1 THEN now() ELSE stage_changed_at END,
              updated_at = now()
        WHERE id = $2`,
      [advance, id],
    );
    await recordActivity(
      {
        inquiryId: id,
        type: kind === 'attempt' ? 'contact_attempt' : 'customer_response',
        actor: admin,
        manual: true,
        note,
        detail: { channel, channel_label: channelLabel(channel), recorded_by_hand: true },
      },
      db,
    );
    if (advance) {
      await recordActivity(
        {
          inquiryId: id,
          type: 'stage_changed',
          actor: admin,
          detail: {
            from: 'new',
            from_label: stageLabel('new'),
            to: 'contacted',
            to_label: stageLabel('contacted'),
            reason: 'A contact attempt was recorded.',
          },
        },
        db,
      );
    }
  });

  revalidateLead(id);
  redirect(back(id, { saved: kind === 'attempt' ? 'Contact attempt recorded' : 'Customer reply recorded' }));
}

/** Records that a price and scope were discussed, and moves the lead to Proposal. */
export async function recordQuotation(form: FormData) {
  const id = idOf(form);
  const { admin, lead } = await requireLead(id);
  const note = text(form, 'note', 2000);
  const move = form.get('move') === 'on';

  await transaction(async (db) => {
    await recordActivity(
      { inquiryId: id, type: 'quotation_discussed', actor: admin, manual: true, note },
      db,
    );
    if (move && lead.stage !== 'proposal') {
      await db.query(
        `UPDATE inquiries
            SET stage = 'proposal', status = $1, stage_changed_at = now(),
                first_contacted_at = COALESCE(first_contacted_at, now()),
                qualified_at = COALESCE(qualified_at, now()),
                updated_at = now()
          WHERE id = $2`,
        [legacyStatusFor('proposal'), id],
      );
      await recordActivity(
        {
          inquiryId: id,
          type: 'stage_changed',
          actor: admin,
          detail: {
            from: lead.stage,
            from_label: stageLabel(lead.stage),
            to: 'proposal',
            to_label: stageLabel('proposal'),
            reason: 'A quotation was recorded.',
          },
        },
        db,
      );
    }
  });

  revalidateLead(id);
  redirect(back(id, { saved: 'Quotation recorded' }));
}

// ---------------------------------------------------------------------------
// Follow-up tasks
// ---------------------------------------------------------------------------

export async function createTask(form: FormData) {
  const id = idOf(form, 'inquiry_id');
  const { admin } = await requireLead(id);
  const title = text(form, 'title', 160);
  const due = parseDueAt(form.get('due_at'));
  const channel = String(form.get('channel') ?? 'other');
  const priority = String(form.get('priority') ?? 'normal');
  const note = text(form, 'note', 2000);
  const assignedRaw = String(form.get('assigned_to') ?? '');

  if (title.length < 2) fail(id, 'Give the follow-up a title.');
  if (!due) fail(id, 'Choose a date and time for the follow-up.');
  if (!isTaskChannel(channel)) fail(id, 'Choose how you will make contact.');
  if (!isPriority(priority)) fail(id, 'Choose a priority.');
  const assignedTo = assignedRaw === '' ? admin.id : Number(assignedRaw) || null;

  await transaction(async (db) => {
    const { rows } = await db.query<{ id: number }>(
      `INSERT INTO lead_tasks (inquiry_id, title, due_at, channel, priority, note, assigned_to, created_by)
       VALUES ($2, $3, ($1::timestamp AT TIME ZONE 'Asia/Dhaka'), $4, $5, $6, $7, $8)
       RETURNING id`,
      [due, id, title, channel, priority, note, assignedTo, admin.id],
    );
    await db.query(REFRESH_NEXT_FOLLOW_UP, [id]);
    await recordActivity(
      {
        inquiryId: id,
        type: 'task_created',
        actor: admin,
        detail: { task_id: rows[0].id, title, due_at: due, channel, channel_label: channelLabel(channel), priority },
      },
      db,
    );
  });

  revalidateLead(id);
  revalidatePath('/admin/leads/follow-ups');
  redirect(back(id, { saved: 'Follow-up scheduled' }));
}

/**
 * Completes a follow-up and, optionally, schedules the next one in the same step.
 *
 * The pairing is deliberate: "what happened, and what next" is one decision for the
 * person making it, and splitting it into two screens is how follow-ups stop happening.
 */
export async function completeTask(form: FormData) {
  const taskId = idOf(form, 'task_id');
  const { admin } = await requireTaskLead(taskId);
  const task = await queryOne<{ id: number; inquiry_id: number; title: string; status: string }>(
    'SELECT id, inquiry_id, title, status FROM lead_tasks WHERE id = $1',
    [taskId],
  );
  if (!task) redirect('/admin/leads/follow-ups?error=That%20follow-up%20no%20longer%20exists');
  const id = task.inquiry_id;
  if (task.status !== 'pending') fail(id, 'That follow-up has already been closed.');

  const outcome = text(form, 'outcome', 1000);
  const nextTitle = text(form, 'next_title', 160);
  const nextDue = parseDueAt(form.get('next_due_at'));
  if (nextTitle && !nextDue) fail(id, 'Choose a date for the next follow-up, or leave its title empty.');

  await transaction(async (db) => {
    await db.query(
      `UPDATE lead_tasks SET status = 'completed', completed_at = now(), outcome = $1, updated_at = now()
        WHERE id = $2 AND status = 'pending'`,
      [outcome, taskId],
    );
    await recordActivity(
      {
        inquiryId: id,
        type: 'task_completed',
        actor: admin,
        note: outcome,
        detail: { task_id: taskId, title: task.title },
      },
      db,
    );

    if (nextTitle && nextDue) {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO lead_tasks (inquiry_id, title, due_at, channel, priority, note, assigned_to, created_by)
         VALUES ($2, $3, ($1::timestamp AT TIME ZONE 'Asia/Dhaka'), 'other', 'normal', '', $4, $4)
         RETURNING id`,
        [nextDue, id, nextTitle, admin.id],
      );
      await recordActivity(
        {
          inquiryId: id,
          type: 'task_created',
          actor: admin,
          detail: { task_id: rows[0].id, title: nextTitle, due_at: nextDue, follows: taskId },
        },
        db,
      );
    }

    await db.query(REFRESH_NEXT_FOLLOW_UP, [id]);
  });

  revalidateLead(id);
  revalidatePath('/admin/leads/follow-ups');
  redirect(back(id, { saved: nextTitle ? 'Follow-up completed and the next one scheduled' : 'Follow-up completed' }));
}

export async function rescheduleTask(form: FormData) {
  const taskId = idOf(form, 'task_id');
  const { admin } = await requireTaskLead(taskId);
  const task = await queryOne<{ id: number; inquiry_id: number; title: string; status: string }>(
    'SELECT id, inquiry_id, title, status FROM lead_tasks WHERE id = $1',
    [taskId],
  );
  if (!task) redirect('/admin/leads/follow-ups?error=That%20follow-up%20no%20longer%20exists');
  const id = task.inquiry_id;
  const due = parseDueAt(form.get('due_at'));
  if (!due) fail(id, 'Choose a new date and time.');
  if (task.status !== 'pending') fail(id, 'A closed follow-up cannot be rescheduled. Schedule a new one.');

  await transaction(async (db) => {
    await db.query(
      `UPDATE lead_tasks SET due_at = ($1::timestamp AT TIME ZONE 'Asia/Dhaka'), updated_at = now() WHERE id = $2`,
      [due, taskId],
    );
    await db.query(REFRESH_NEXT_FOLLOW_UP, [id]);
    await recordActivity(
      { inquiryId: id, type: 'task_rescheduled', actor: admin, detail: { task_id: taskId, title: task.title, due_at: due } },
      db,
    );
  });

  revalidateLead(id);
  revalidatePath('/admin/leads/follow-ups');
  redirect(back(id, { saved: 'Follow-up rescheduled' }));
}

export async function cancelTask(form: FormData) {
  const taskId = idOf(form, 'task_id');
  const { admin } = await requireTaskLead(taskId);
  const task = await queryOne<{ id: number; inquiry_id: number; title: string }>(
    'SELECT id, inquiry_id, title FROM lead_tasks WHERE id = $1',
    [taskId],
  );
  if (!task) redirect('/admin/leads/follow-ups?error=That%20follow-up%20no%20longer%20exists');
  const id = task.inquiry_id;
  const reason = text(form, 'reason', 500);

  await transaction(async (db) => {
    await db.query(
      `UPDATE lead_tasks SET status = 'cancelled', updated_at = now() WHERE id = $1 AND status = 'pending'`,
      [taskId],
    );
    await db.query(REFRESH_NEXT_FOLLOW_UP, [id]);
    await recordActivity(
      { inquiryId: id, type: 'task_cancelled', actor: admin, note: reason, detail: { task_id: taskId, title: task.title } },
      db,
    );
  });

  revalidateLead(id);
  revalidatePath('/admin/leads/follow-ups');
  redirect(back(id, { saved: 'Follow-up cancelled' }));
}

// ---------------------------------------------------------------------------
// Attribution recorded by hand
// ---------------------------------------------------------------------------

/**
 * Lets an administrator record where a lead came from when the website could not observe
 * it — a phone call, a referral mentioned in conversation, a lead typed in from a
 * notebook.
 *
 * Stored with provenance `manual`, which is why that value exists. It must never be
 * mistaken for something the website measured, and the campaign report keeps the two
 * apart.
 */
export async function setLeadSource(form: FormData) {
  const id = idOf(form);
  const { admin } = await requireLead(id);
  const campaign = cleanUtm(form.get('utm_campaign'));
  const utmSource = cleanUtm(form.get('utm_source'));
  const utmMedium = cleanUtm(form.get('utm_medium'));
  const detail = text(form, 'source_detail', 200);

  if (!campaign && !utmSource && !detail) fail(id, 'Enter at least a source or a short description.');

  await transaction(async (db) => {
    await db.query(
      `INSERT INTO lead_attribution (inquiry_id, utm_source, utm_medium, utm_campaign, provenance, captured_at)
       VALUES ($1, $2, $3, $4, 'manual', now())
       ON CONFLICT (inquiry_id) DO UPDATE
         SET utm_source = EXCLUDED.utm_source,
             utm_medium = EXCLUDED.utm_medium,
             utm_campaign = EXCLUDED.utm_campaign,
             provenance = 'manual',
             captured_at = now()`,
      [id, utmSource, utmMedium, campaign],
    );
    await db.query('UPDATE inquiries SET source = $1, source_detail = $2, updated_at = now() WHERE id = $3', [
      sourceFor('manual'),
      detail || [utmSource, utmMedium].filter(Boolean).join(' / '),
      id,
    ]);
    await recordActivity(
      {
        inquiryId: id,
        type: 'note_added',
        actor: admin,
        manual: true,
        note: `Source recorded by hand: ${[utmSource, utmMedium, campaign, detail].filter(Boolean).join(' · ')}`,
        detail: { provenance: 'manual', provenance_label: PROVENANCE_LABELS.manual },
      },
      db,
    );
  });

  revalidateLead(id);
  redirect(back(id, { saved: 'Source recorded' }));
}

// ---------------------------------------------------------------------------
// Deletion
// ---------------------------------------------------------------------------

/*
 * There is no delete action here, on purpose.
 *
 * The GP-04 `deleteInquiry` in ./actions.ts already removes one lead at the customer's
 * request, together with its uploaded files and their folder, and migration 0004 attached
 * the new CRM tables to it with ON DELETE CASCADE — so the timeline, the follow-ups, the
 * attribution and the notification records go with it. Adding a second deletion path
 * would be a second thing to keep correct.
 *
 * There is deliberately no bulk delete and no export either. Both are what turn a single
 * compromised administrator session into the whole customer base, and neither is needed to
 * run the business from this panel.
 */

/** The queue view's inline stage change, used by the pipeline board. */
export async function moveOnBoard(form: FormData) {
  const id = idOf(form);
  const to = String(form.get('stage') ?? '');
  const { admin, lead } = await requireLead(id);
  if (!isStage(to)) redirect('/admin/leads/pipeline?error=Unknown%20stage');
  const check = checkTransition(lead.stage, to, '');
  if (!check.ok) {
    // A stage that needs a reason cannot be set from a board card, because a board card
    // has nowhere to type one. The owner is sent to the lead, where it can be given.
    redirect(back(id, { error: check.error, stage: to }));
  }

  const stamps = stampsFor(to);
  await transaction(async (db) => {
    await db.query(
      `UPDATE inquiries
          SET stage = $1, status = $2, stage_changed_at = now(),
              first_contacted_at = CASE WHEN $3 THEN COALESCE(first_contacted_at, now()) ELSE first_contacted_at END,
              qualified_at       = CASE WHEN $4 THEN COALESCE(qualified_at, now())       ELSE qualified_at END,
              converted_at       = CASE WHEN $5 THEN COALESCE(converted_at, now())       ELSE converted_at END,
              closed_at          = CASE WHEN $6 THEN now() ELSE NULL END,
              updated_at = now()
        WHERE id = $7`,
      [to, legacyStatusFor(to), stamps.first_contacted_at, stamps.qualified_at, stamps.converted_at, stamps.closed_at, id],
    );
    await recordActivity(
      {
        inquiryId: id,
        type: 'stage_changed',
        actor: admin,
        detail: { from: lead.stage, from_label: stageLabel(lead.stage), to, to_label: stageLabel(to), via: 'pipeline' },
      },
      db,
    );
    if (to === 'converted') {
      await recordActivity({ inquiryId: id, type: 'converted', actor: admin, detail: { via: 'pipeline' } }, db);
    }
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/admin/leads/pipeline');
  redirect(`/admin/leads/pipeline?saved=${encodeURIComponent(`${lead.ref_code} → ${stageLabel(to)}`)}`);
}
