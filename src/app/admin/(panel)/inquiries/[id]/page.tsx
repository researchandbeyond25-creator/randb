import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import DeleteButton from '@/components/admin/DeleteButton';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, FormSection } from '@/components/admin/kit/form';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { StatusPill } from '@/components/admin/kit/status';
import { IconExternal } from '@/components/admin/icons';
import { IconFile } from '@/components/icons';
import { query, queryOne } from '@/lib/db';
import { formatBytes, formatDate, formatDateTime, whatsappLink } from '@/lib/format';
import { isLang, LANG_NAMES } from '@/lib/i18n';
import { BUDGET_RANGES, CONTACT_METHODS, INQUIRY_STATUSES, labelOf } from '@/lib/options';
import type { Inquiry, InquiryFile } from '@/lib/types';
import { deleteInquiry, updateInquiry } from '../../../actions';

/**
 * GP-03 — one project request.
 *
 * The client's own details are grouped and marked `data-customer`, both so the record
 * reads as one block and so the screenshot mask can redact it without guessing which
 * fields hold personal information.
 */

export default async function InquiryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { saved, error } = await searchParams;
  const inquiryId = Number(id) || 0;

  const inquiry = await queryOne<Inquiry>('SELECT * FROM inquiries WHERE id = $1', [inquiryId]);
  if (!inquiry) notFound();
  const files = await query<InquiryFile>(
    'SELECT * FROM inquiry_files WHERE inquiry_id = $1 ORDER BY id',
    [inquiryId],
  );

  const contact: [string, React.ReactNode][] = [
    ['Name', inquiry.name],
    [
      'Email',
      <a
        key="e"
        href={`mailto:${inquiry.email}?subject=${encodeURIComponent(`Your project request ${inquiry.ref_code}`)}`}
        className="text-signal-600 font-medium hover:underline"
      >
        {inquiry.email}
      </a>,
    ],
    [
      'Phone',
      <span key="p" className="inline-flex flex-wrap items-center gap-x-3">
        {inquiry.phone}
        <a
          href={whatsappLink(inquiry.phone)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-signal-600 inline-flex items-center gap-1 font-medium hover:underline"
        >
          WhatsApp
          <IconExternal size={12} />
        </a>
      </span>,
    ],
    ['Preferred contact', labelOf(CONTACT_METHODS, inquiry.contact_method)],
  ];

  const project: [string, React.ReactNode][] = [
    ['Service', inquiry.service_title || '—'],
    ['Budget', labelOf(BUDGET_RANGES, inquiry.budget_range) || '—'],
    ['Deadline', formatDate(inquiry.deadline) || '—'],
    ['Site language', isLang(inquiry.lang) ? LANG_NAMES[inquiry.lang] : inquiry.lang],
    ['Received', formatDateTime(inquiry.created_at)],
  ];

  return (
    <>
      <p className="mb-3 text-[0.86rem]">
        <Link href="/admin/inquiries" className="text-muted hover:underline">
          ← All project requests
        </Link>
      </p>
      <PageHeader
        title={`Request ${inquiry.ref_code}`}
        meta={<StatusPill status={inquiry.status} />}
        actions={
          <a
            href={`mailto:${inquiry.email}?subject=${encodeURIComponent(`Your project request ${inquiry.ref_code}`)}`}
            className="ad-btn ad-btn-primary"
          >
            Reply by email
          </a>
        }
      />

      {saved ? (
        <InlineMessage tone="success" className="mb-5">
          Changes saved.
        </InlineMessage>
      ) : null}
      {error ? (
        <InlineMessage tone="danger" className="mb-5">
          {error}
        </InlineMessage>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Client" />
            <dl className="grid gap-x-6 gap-y-2.5 px-5 py-4 text-[0.9rem] sm:grid-cols-[9rem_1fr]">
              {contact.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-ink break-words" data-customer="true">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel>
            <PanelHeader title="Project" />
            <dl className="grid gap-x-6 gap-y-2.5 px-5 py-4 text-[0.9rem] sm:grid-cols-[9rem_1fr]">
              {project.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-ink break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel>
            <PanelHeader title="What the client wrote" />
            <p
              className="text-ink px-5 py-4 text-[0.93rem] leading-relaxed break-words whitespace-pre-wrap"
              data-customer="true"
            >
              {inquiry.description}
            </p>
          </Panel>

          <Panel className="overflow-hidden">
            <PanelHeader
              title="Attached files"
              description={files.length === 0 ? undefined : 'Downloads are private to signed-in admins.'}
            />
            {files.length === 0 ? (
              <p className="text-muted px-5 py-4 text-[0.9rem]">The client did not attach any files.</p>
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
        </div>

        <div className="space-y-5 xl:sticky xl:top-20">
          <form action={updateInquiry}>
            <FormSection title="Status and notes">
              <input type="hidden" name="id" value={inquiry.id} />
              <Field label="Status" name="status">
                <select id="status" name="status" defaultValue={inquiry.status} className="ad-input">
                  {INQUIRY_STATUSES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Internal note" name="admin_note" hint="Only admins see this note.">
                <textarea
                  id="admin_note"
                  name="admin_note"
                  rows={7}
                  defaultValue={inquiry.admin_note}
                  placeholder="Quoted price, agreed timeline, follow-up reminders…"
                  className="ad-input resize-y"
                  aria-describedby="admin_note-hint"
                />
              </Field>
              <button type="submit" className="ad-btn ad-btn-primary w-full">
                Save changes
              </button>
            </FormSection>
          </form>

          <Panel padded>
            <h2 className="font-display text-heading text-[0.95rem] font-semibold">Delete this request</h2>
            <p className="text-muted mt-1.5 text-[0.86rem]">
              Removes the request and its uploaded files permanently. Use this when a client asks for their data
              to be deleted.
            </p>
            <form action={deleteInquiry} className="mt-3">
              <input type="hidden" name="id" value={inquiry.id} />
              <DeleteButton
                label="Delete request"
                title={`Delete request ${inquiry.ref_code}?`}
                confirmText="The request and every file attached to it are deleted permanently. This cannot be undone."
                confirmWord="delete"
              />
            </form>
          </Panel>
        </div>
      </div>
    </>
  );
}
