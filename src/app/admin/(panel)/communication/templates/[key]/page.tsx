import { notFound } from 'next/navigation';
import { saveTemplate } from '@/app/admin/comms-actions';
import { Field, FormActions, FormSection, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { query } from '@/lib/db';
import { templateByKey, templateFor } from '@/lib/comms/send';
import { PLACEHOLDERS, placeholdersIn, renderTemplate, type TemplateContext } from '@/lib/comms/template';

export const dynamic = 'force-dynamic';

/**
 * GP-07.3 — the template editor.
 *
 * The preview below is produced by the same renderer the send path uses, against an
 * obviously fake context. That matters more than it sounds: a preview built by a second
 * piece of code is a preview that can disagree with what gets sent.
 *
 * The sample values are visibly synthetic — no real lead's name or reference appears on
 * this screen, so previewing a template never discloses a customer.
 */

const SAMPLE: TemplateContext = {
  lead_name: 'A. Example',
  ref_code: 'RB-0000-0000',
  service_title: 'Sample service',
  message: 'This is where the message you write for one person appears.',
  sender_name: 'You',
  business_name: 'Research & Beyond',
};

type Revision = {
  id: number;
  revision: number;
  subject_en: string;
  subject_bn: string;
  changed_at: string;
  changed_by_name: string | null;
};

export default async function TemplateEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('comms.templates');
  const { key } = await params;
  const flash = await searchParams;
  const template = await templateByKey(decodeURIComponent(key));
  if (!template) notFound();

  const revisions = await query<Revision>(
    `SELECT r.id, r.revision, r.subject_en, r.subject_bn, r.changed_at::text, a.name AS changed_by_name
       FROM email_template_revisions r
       LEFT JOIN admins a ON a.id = r.changed_by
      WHERE r.template_key = $1
      ORDER BY r.revision DESC
      LIMIT 10`,
    [template.key],
  ).catch(() => []);

  const previews = (['en', 'bn'] as const).map((lang) => {
    const { subject, body } = templateFor(template, lang);
    return { lang, rendered: renderTemplate({ subject, body, context: SAMPLE }), filled: Boolean(subject && body) };
  });

  const used = [...new Set([...placeholdersIn(template.subject_en + template.body_en), ...placeholdersIn(template.subject_bn + template.body_bn)])];

  return (
    <>
      <PageHeader
        title={template.name}
        description={`${template.purpose.replace(/_/g, ' ')} · revision ${template.revision}`}
        meta={
          <>
            {template.is_active ? <Pill tone="success">active</Pill> : <Pill tone="neutral">inactive</Pill>}
            {template.is_system ? <Pill tone="info">ships with the release</Pill> : null}
          </>
        }
      />

      {flash.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {flash.error}
        </InlineMessage>
      ) : flash.saved ? (
        <InlineMessage tone="success" className="mb-5">
          {flash.saved}
        </InlineMessage>
      ) : null}

      <form action={saveTemplate}>
        <input type="hidden" name="key" value={template.key} />

        <FormSection title="Wording" description="Plain text. A line break is a line break; two make a new paragraph.">
          <Field label="Name" name="name" required>
            <input
              {...fieldProps('name', { required: true })}
              type="text"
              maxLength={100}
              defaultValue={template.name}
              className="ad-input"
            />
          </Field>

          <div className="space-y-4">
            <Field label="Subject (English)" name="subject_en">
              <input
                {...fieldProps('subject_en')}
                type="text"
                maxLength={200}
                defaultValue={template.subject_en}
                className="ad-input"
              />
            </Field>
            <Field label="Message (English)" name="body_en">
              <textarea
                {...fieldProps('body_en')}
                rows={12}
                maxLength={20000}
                defaultValue={template.body_en}
                className="ad-input font-mono text-[0.84rem]"
              />
            </Field>
            <Field label="Subject (বাংলা)" name="subject_bn">
              <input
                {...fieldProps('subject_bn')}
                type="text"
                maxLength={200}
                defaultValue={template.subject_bn}
                className="ad-input"
              />
            </Field>
            <Field label="Message (বাংলা)" name="body_bn">
              <textarea
                {...fieldProps('body_bn')}
                rows={12}
                maxLength={20000}
                defaultValue={template.body_bn}
                className="ad-input font-mono text-[0.84rem]"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection
          title="Availability"
          description="An inactive template cannot be sent. The automatic enquiry emails are not affected either way."
        >
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              name="is_active"
              defaultChecked={template.is_active}
              className="mt-1 h-4 w-4 accent-[var(--rb-accent)]"
            />
            <span>
              <span className="text-ink block font-medium">Available when sending to a lead</span>
              <span className="text-muted block text-[0.84rem]">
                Needs a complete subject and message in at least one language.
              </span>
            </span>
          </label>
        </FormSection>

        <FormActions submitLabel="Save template" cancelHref="/admin/communication/templates" />
      </form>

      <Panel padded className="mt-6">
        <PanelHeader
          title="Preview"
          description="Rendered by the same code that renders a real send, against sample values."
        />
        {previews.map(({ lang, rendered, filled }) => (
          <div key={lang} className="mt-4 border-t pt-4 first:border-0 first:pt-0" style={{ borderColor: 'var(--rb-ad-line)' }}>
            <p className="text-subtle text-[0.8rem] font-semibold uppercase tracking-wide">
              {lang === 'en' ? 'English' : 'বাংলা'}
              {filled ? '' : ' — falls back to the other language'}
            </p>
            {rendered.unknown.length > 0 ? (
              <InlineMessage tone="danger" className="mt-2">
                {rendered.unknown.map((k) => `{{${k}}}`).join(', ')} {rendered.unknown.length === 1 ? 'is not' : 'are not'} an
                approved placeholder. Saving will be refused until it is removed.
              </InlineMessage>
            ) : null}
            <p className="text-heading mt-2 font-semibold">{rendered.subject || <span className="text-subtle">no subject</span>}</p>
            <pre className="text-muted mt-2 whitespace-pre-wrap font-sans text-[0.88rem] leading-relaxed">
              {rendered.text || 'No message body.'}
            </pre>
          </div>
        ))}
      </Panel>

      <Panel padded className="mt-6">
        <PanelHeader title="Placeholders in use" description="Checked against the approved registry on every save." />
        <div className="mt-3 flex flex-wrap gap-2">
          {used.length === 0 ? <span className="text-subtle text-[0.86rem]">None.</span> : null}
          {used.map((placeholder) => (
            <Pill key={placeholder} tone={placeholder in PLACEHOLDERS ? 'info' : 'danger'}>
              {`{{${placeholder}}}`}
            </Pill>
          ))}
        </div>
      </Panel>

      <Panel padded className="mt-6">
        <PanelHeader title="History" description="Written before each overwrite, so this is what the template said." />
        {revisions.length === 0 ? (
          <p className="text-muted mt-3 text-[0.88rem]">No edits yet. The first save records the shipped wording.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {revisions.map((revision) => (
              <li key={revision.id} className="flex flex-wrap items-baseline gap-2.5">
                <Pill tone="neutral">r{revision.revision}</Pill>
                <span className="text-ink min-w-[14rem] flex-1 text-[0.86rem]">
                  {revision.subject_en || revision.subject_bn || '(no subject)'}
                </span>
                <span className="text-subtle text-[0.8rem]">
                  {new Date(revision.changed_at).toLocaleString('en-GB')}
                  {revision.changed_by_name ? ` · ${revision.changed_by_name}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
