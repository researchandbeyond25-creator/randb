import crypto from 'node:crypto';
import { logContactLink, previewMessage, sendMessage } from '@/app/admin/comms-actions';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { can, type AdminIdentity } from '@/lib/access/session';
import { communicationsForLead, type CommunicationRow } from '@/lib/comms/history';
import { activeTemplates, previewSend, transportInUse, type SendTarget } from '@/lib/comms/send';

/**
 * GP-07.3 — one lead's correspondence, and the only place a message can be sent.
 *
 * ## Two steps on purpose
 *
 * Composing shows a preview; the preview carries a key; sending posts that key back. The
 * key is a digest of the lead, the template, the language and the message, so the thing
 * that was approved is the thing that goes out, and submitting the form twice sends once —
 * the second attempt collides with the unique index on `idempotency_key`.
 *
 * ## What each row below means
 *
 * An email row is a message this system handed to a transport. A logged row is somebody
 * writing down what they did. A link row means an administrator opened WhatsApp or a phone
 * dialler from this screen; whether they then said anything is not visible from here, and
 * the row does not pretend otherwise.
 */

export function idempotencyKeyFor(input: {
  inquiryId: number;
  templateKey: string;
  lang: string;
  message: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(`${input.inquiryId}|${input.templateKey}|${input.lang}|${input.message}`)
    .digest('hex')
    .slice(0, 48);
}

function rowPill(row: CommunicationRow) {
  if (row.kind === 'manual_log') return <Pill tone="neutral">logged by hand</Pill>;
  if (row.kind === 'contact_link') return <Pill tone="neutral">link opened — nothing sent</Pill>;
  if (row.delivery_status === 'accepted') {
    return row.transport === 'mock' ? <Pill tone="info">recorded, not sent</Pill> : <Pill tone="success">accepted by the server</Pill>;
  }
  if (row.delivery_status === 'failed') return <Pill tone="danger">refused</Pill>;
  return <Pill tone="warning">{row.delivery_status.replace(/_/g, ' ')}</Pill>;
}

export default async function Communication({
  identity,
  target,
  businessName,
  compose,
}: {
  identity: AdminIdentity;
  target: SendTarget;
  businessName: string;
  /** The preview request carried back from `previewMessage`, if there is one. */
  compose?: { templateKey: string; lang: string; message: string };
}) {
  const [history, templates] = await Promise.all([
    communicationsForLead(identity, target.inquiryId),
    can(identity, 'comms.send') ? activeTemplates() : Promise.resolve([]),
  ]);

  const maySend = can(identity, 'comms.send');
  const chosen = compose ? templates.find((t) => t.key === compose.templateKey) ?? null : null;
  const preview =
    chosen && compose
      ? previewSend({
          template: chosen,
          target,
          message: compose.message,
          senderName: identity.name,
          businessName,
          lang: compose.lang,
        })
      : null;

  return (
    // The anchor is on a wrapper rather than the panel: the kit's Panel takes no id, and
    // `previewMessage` redirects back to #communication so the preview is in view.
    <div id="communication">
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Communication"
        description="What has been said to this customer, and what actually happened to it."
      />

      {maySend ? (
        <div className="border-t px-5 py-4" style={{ borderColor: 'var(--rb-ad-line)' }}>
          {templates.length === 0 ? (
            <InlineMessage tone="info">
              No template is active, so there is nothing to send. Activate one under Communication → Email templates.
            </InlineMessage>
          ) : (
            <>
              <form action={previewMessage} className="space-y-3">
                <input type="hidden" name="inquiry_id" value={target.inquiryId} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="template_key" className="text-subtle block text-[0.78rem] font-semibold">
                      Template
                    </label>
                    <select
                      id="template_key"
                      name="template_key"
                      defaultValue={compose?.templateKey ?? templates[0].key}
                      className="ad-input mt-1"
                    >
                      {templates.map((template) => (
                        <option key={template.key} value={template.key}>
                          {template.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="comms_lang" className="text-subtle block text-[0.78rem] font-semibold">
                      Language
                    </label>
                    <select
                      id="comms_lang"
                      name="lang"
                      defaultValue={compose?.lang ?? (target.lang === 'bn' ? 'bn' : 'en')}
                      className="ad-input mt-1"
                    >
                      <option value="en">English</option>
                      <option value="bn">বাংলা</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="comms_message" className="text-subtle block text-[0.78rem] font-semibold">
                    Your message
                  </label>
                  <textarea
                    id="comms_message"
                    name="message"
                    rows={5}
                    maxLength={4000}
                    defaultValue={compose?.message ?? ''}
                    className="ad-input mt-1"
                    placeholder="The part you write for this one person. The template supplies the greeting and the sign-off."
                  />
                </div>
                <button type="submit" className="ad-btn ad-btn-ghost">
                  Preview
                </button>
              </form>

              {preview ? (
                <div className="mt-4 rounded-lg border p-4" style={{ borderColor: 'var(--rb-ad-line)' }}>
                  <p className="text-subtle text-[0.78rem] font-semibold uppercase tracking-wide">
                    Exactly what would be sent
                  </p>
                  <p className="text-ink mt-2 text-[0.82rem]">
                    To <span data-customer="true">{target.email || 'no address on file'}</span>
                  </p>
                  <p className="text-heading mt-2 font-semibold">{preview.subject}</p>
                  <pre className="text-muted mt-2 whitespace-pre-wrap font-sans text-[0.88rem] leading-relaxed" data-customer="true">
                    {preview.text}
                  </pre>
                  {preview.unknown.length > 0 ? (
                    <InlineMessage tone="danger" className="mt-3">
                      This template uses {preview.unknown.map((k) => `{{${k}}}`).join(', ')}, which is not approved.
                      Nothing can be sent until the template is corrected.
                    </InlineMessage>
                  ) : (
                    <form action={sendMessage} className="mt-3 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="inquiry_id" value={target.inquiryId} />
                      <input type="hidden" name="template_key" value={chosen?.key ?? ''} />
                      <input type="hidden" name="lang" value={compose?.lang ?? 'en'} />
                      <input type="hidden" name="message" value={compose?.message ?? ''} />
                      <input
                        type="hidden"
                        name="idempotency_key"
                        value={idempotencyKeyFor({
                          inquiryId: target.inquiryId,
                          templateKey: chosen?.key ?? '',
                          lang: compose?.lang ?? 'en',
                          message: compose?.message ?? '',
                        })}
                      />
                      <button type="submit" className="ad-btn ad-btn-primary">
                        {transportInUse() === 'mock' ? 'Record this message' : 'Send this message'}
                      </button>
                      <span className="text-subtle text-[0.82rem]">
                        {transportInUse() === 'mock'
                          ? 'Live sending is off: the message is recorded against this lead and nothing leaves this installation.'
                          : 'The mail server will be asked to deliver it. Acceptance is not proof it reached the inbox.'}
                      </span>
                    </form>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {can(identity, 'comms.log') ? (
        <div className="border-t px-5 py-4" style={{ borderColor: 'var(--rb-ad-line)' }}>
          <p className="text-subtle text-[0.78rem] font-semibold uppercase tracking-wide">Opened a link</p>
          <p className="text-muted mt-1 text-[0.84rem]">
            If you used the Email or WhatsApp buttons at the top of this page, note it here. Opening a link sends
            nothing — this records only that you opened it.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(['whatsapp', 'phone', 'email'] as const).map((channel) => (
              <form action={logContactLink} key={channel}>
                <input type="hidden" name="inquiry_id" value={target.inquiryId} />
                <input type="hidden" name="channel" value={channel} />
                <button type="submit" className="ad-btn ad-btn-ghost">
                  Note {channel} link
                </button>
              </form>
            ))}
          </div>
        </div>
      ) : null}

      {history.length === 0 ? (
        <p className="text-muted border-t px-5 py-4 text-[0.9rem]" style={{ borderColor: 'var(--rb-ad-line)' }}>
          Nothing has been sent or logged for this lead yet.
        </p>
      ) : (
        <ul>
          {history.map((row) => (
            <li key={row.id} className="px-5 py-3.5" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
              <div className="flex flex-wrap items-center gap-2.5">
                {rowPill(row)}
                <span className="text-ink min-w-[12rem] flex-1 text-[0.9rem]" data-customer="true">
                  {row.subject || row.channel}
                </span>
                <span className="text-subtle text-[0.8rem]">
                  {new Date(row.occurred_at).toLocaleString('en-GB')}
                  {row.actor_label ? ` · ${row.actor_label}` : ''}
                </span>
              </div>
              {row.failure_category ? (
                <p className="text-danger mt-1 text-[0.82rem]">Failure category: {row.failure_category}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
    </div>
  );
}
