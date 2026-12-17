'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { assertPermission } from '@/lib/access/guard';
import { recordAudit } from '@/lib/access/audit';
import { canReachLead } from '@/lib/access/session';
import { transaction } from '@/lib/db';
import { leadById } from '@/lib/crm/leads';
import { getSettings } from '@/lib/data';
import { publicContacts } from '@/lib/public-contacts';
import { markAllRead, markRead, notify } from '@/lib/comms/notifications';
import { recordContactLink } from '@/lib/comms/history';
import { sendLeadEmail, templateByKey, type SendTarget } from '@/lib/comms/send';
import { validateTemplate } from '@/lib/comms/template';

/**
 * GP-07.3 — writes to the communication module.
 *
 * Same shape as the other GP-07 action files: permission first, validate, write, audit.
 * Three things specific to this one:
 *
 *   * **A send is confirmed before it happens.** The compose form posts a preview; the
 *     preview carries an idempotency key; sending posts that key back. A double-submitted
 *     form therefore cannot send twice, because the second attempt collides with the unique
 *     index on `idempotency_key`.
 *   * **A lead must be in the sender's scope.** `canReachLead` is checked for every action
 *     that touches a lead's correspondence, so an operator restricted to their own leads
 *     cannot email somebody else's customer.
 *   * **No message body goes into the audit log.** The audit entry records that a message
 *     was sent, to which lead, from which template, with what transport outcome. The words
 *     are in the communication record, where the lead-scope rules apply to them.
 */

const COMMS = '/admin/communication';

function back(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function done(path: string, message: string): never {
  revalidatePath(path);
  redirect(`${path}?saved=${encodeURIComponent(message)}`);
}

const text = (form: FormData, field: string, max: number) =>
  String(form.get(field) ?? '')
    .trim()
    .slice(0, max);

// ---------------- Templates ----------------

export async function saveTemplate(form: FormData) {
  const actor = await assertPermission('comms.templates');
  const key = text(form, 'key', 40);
  const existing = await templateByKey(key);
  const here = `${COMMS}/templates/${encodeURIComponent(key)}`;
  if (!existing) back(`${COMMS}/templates`, 'That template no longer exists.');

  const next = {
    name: text(form, 'name', 100) || existing.name,
    subject_bn: text(form, 'subject_bn', 200),
    subject_en: text(form, 'subject_en', 200),
    body_bn: text(form, 'body_bn', 20_000),
    body_en: text(form, 'body_en', 20_000),
    is_active: form.get('is_active') === 'on',
  };

  // Each language is validated on its own. A template with only English filled in is
  // acceptable — the renderer falls back to the other language — but a language that *is*
  // filled in must be valid, and an active template needs at least one complete language.
  for (const [label, subject, body] of [
    ['Bangla', next.subject_bn, next.body_bn],
    ['English', next.subject_en, next.body_en],
  ] as const) {
    if (!subject.trim() && !body.trim()) continue;
    const problem = validateTemplate({ subject, body });
    if (problem) back(here, `${label}: ${problem}`);
  }
  const hasOne =
    (next.subject_en.trim() && next.body_en.trim()) || (next.subject_bn.trim() && next.body_bn.trim());
  if (next.is_active && !hasOne) {
    back(here, 'An active template needs a complete subject and body in at least one language.');
  }

  await transaction(async (db) => {
    // The revision is written from the row as it stands, before the overwrite, so the
    // history holds what the template actually said rather than what it was changed to.
    await db.query(
      `INSERT INTO email_template_revisions
         (template_key, revision, subject_bn, subject_en, body_bn, body_en, changed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (template_key, revision) DO NOTHING`,
      [
        key,
        existing.revision,
        existing.subject_bn,
        existing.subject_en,
        existing.body_bn,
        existing.body_en,
        actor.id,
      ],
    );
    await db.query(
      `UPDATE email_templates
          SET name = $2, subject_bn = $3, subject_en = $4, body_bn = $5, body_en = $6,
              is_active = $7, revision = revision + 1, updated_by = $8, updated_at = now()
        WHERE key = $1`,
      [key, next.name, next.subject_bn, next.subject_en, next.body_bn, next.body_en, next.is_active, actor.id],
    );
  });

  await recordAudit({
    identity: actor,
    action: 'comms.template_update',
    resourceType: 'email_template',
    resourceId: key,
    summary: `Revision ${existing.revision + 1}; ${next.is_active ? 'active' : 'inactive'}.`,
  });
  done(here, `${next.name} saved as revision ${existing.revision + 1}.`);
}

// ---------------- Individual send ----------------

/**
 * The compose form's first step: render the preview and mint the key that will authorise
 * exactly one send of exactly this message.
 *
 * The key covers the lead, the template, the language and the message text. Change any of
 * them and it is a different message with a different key; submit the same one twice and
 * the second attempt is refused.
 */
export async function previewMessage(form: FormData) {
  const actor = await assertPermission('comms.send');
  const inquiryId = Number(form.get('inquiry_id')) || 0;
  if (!(await canReachLead(actor, inquiryId))) back('/admin/leads', 'That lead is not in your scope.');
  const params = new URLSearchParams({
    template: text(form, 'template_key', 40),
    lang: text(form, 'lang', 2) === 'bn' ? 'bn' : 'en',
    message: text(form, 'message', 4000),
    compose: '1',
  });
  redirect(`/admin/leads/${inquiryId}?${params.toString()}#communication`);
}

export async function sendMessage(form: FormData) {
  const actor = await assertPermission('comms.send');
  const inquiryId = Number(form.get('inquiry_id')) || 0;
  const here = `/admin/leads/${inquiryId}`;

  if (!(await canReachLead(actor, inquiryId))) back('/admin/leads', 'That lead is not in your scope.');

  const lead = await leadById(inquiryId);
  if (!lead) back('/admin/leads', 'That lead no longer exists.');

  const template = await templateByKey(text(form, 'template_key', 40));
  if (!template) back(here, 'Choose a template to send.');
  if (!template.is_active) back(here, 'That template is not active, so it cannot be sent.');

  const message = text(form, 'message', 4000);
  if (!message) back(here, 'Write the message that goes in the {{message}} placeholder.');

  const lang = text(form, 'lang', 2) === 'bn' ? 'bn' : 'en';
  const idempotencyKey = text(form, 'idempotency_key', 120);
  if (!idempotencyKey) back(here, 'Preview the message before sending it.');

  const contacts = publicContacts(await getSettings());
  const businessName =
    (lang === 'bn' ? contacts.company_name_bn : contacts.company_name_en) || contacts.company_name_en || '';

  const target: SendTarget = {
    inquiryId,
    refCode: lead.ref_code,
    name: lead.name,
    email: lead.email,
    serviceTitle: lead.service_title || lead.interest_title || '',
    lang,
  };

  const outcome = await sendLeadEmail({
    identity: actor,
    template,
    target,
    message,
    senderName: actor.name,
    businessName,
    lang,
    idempotencyKey,
  });

  await recordAudit({
    identity: actor,
    action: 'comms.send',
    resourceType: 'lead',
    resourceId: String(inquiryId),
    outcome: outcome.ok ? 'ok' : 'failed',
    // Template, transport and status only. The words are in the communication record.
    summary: `${template.key} → ${lead.ref_code} (${outcome.transport}, ${outcome.status}).`,
  });

  if (!outcome.ok) {
    // A failure is worth an operational alert: somebody has to notice that a customer was
    // not reached, and the lead screen is not where an owner is looking.
    if (outcome.status === 'failed') {
      await notify({
        kind: 'communication_failed',
        severity: 'warning',
        title: `A message to ${lead.ref_code} was refused by the mail server`,
        body: 'The failure is recorded against the lead. Nothing was retried automatically.',
        link: `/admin/leads/${inquiryId}`,
        resourceType: 'lead',
        resourceId: String(inquiryId),
        requiredPermission: 'comms.view',
        dedupeKey: `comms_failed:${outcome.communicationId ?? inquiryId}`,
      });
    }
    back(here, outcome.message);
  }
  done(here, outcome.message);
}

/**
 * Records that somebody opened a WhatsApp, phone or email link for a lead.
 *
 * Called by the lead screen's contact buttons. It says what happened and nothing more:
 * clicking the link opens another application, and whether a message was then written and
 * sent is not visible from here. The screen's wording and the row's `contact_link` kind
 * both say so.
 */
export async function logContactLink(form: FormData) {
  const actor = await assertPermission('comms.log');
  const inquiryId = Number(form.get('inquiry_id')) || 0;
  const channelInput = text(form, 'channel', 20);
  const channel = channelInput === 'whatsapp' || channelInput === 'phone' || channelInput === 'email' ? channelInput : null;
  if (!channel) back(`/admin/leads/${inquiryId}`, 'Unknown contact channel.');
  if (!(await canReachLead(actor, inquiryId))) back('/admin/leads', 'That lead is not in your scope.');

  await recordContactLink({ identity: actor, inquiryId, channel, target: text(form, 'target', 254) });
  done(`/admin/leads/${inquiryId}`, 'Noted that you opened the link. Nothing was sent from here.');
}

// ---------------- Notifications ----------------

export async function markNotificationRead(form: FormData) {
  const actor = await assertPermission('notifications.view');
  const id = Number(form.get('id')) || 0;
  await markRead(actor, id);
  revalidatePath('/admin/notifications');
  redirect('/admin/notifications');
}

export async function markAllNotificationsRead() {
  const actor = await assertPermission('notifications.view');
  const n = await markAllRead(actor);
  done('/admin/notifications', n > 0 ? `${n} marked as read.` : 'Nothing was unread.');
}
