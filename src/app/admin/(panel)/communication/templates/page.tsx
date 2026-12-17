import Link from 'next/link';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { can } from '@/lib/access/session';
import { allTemplates } from '@/lib/comms/send';
import { PLACEHOLDERS } from '@/lib/comms/template';

export const dynamic = 'force-dynamic';

/**
 * GP-07.3 — the template list.
 *
 * An inactive template changes nothing. The two automatic enquiry emails keep coming from
 * `src/lib/mail.ts` exactly as they did before this batch; a template here is only used
 * when an administrator picks it on a lead and sends it deliberately.
 */
export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('comms.view');
  const flash = await searchParams;
  const rows = await allTemplates();
  const manage = can(identity, 'comms.templates');

  return (
    <>
      <PageHeader
        title="Email templates"
        description="The wording individual lead emails are written from, in both languages."
        meta={<Pill tone="info">{rows.filter((r) => r.is_active).length} active</Pill>}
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

      <InlineMessage tone="info">
        A template is plain text with <code>{'{{placeholder}}'}</code> markers. There is no HTML, no condition and no
        expression — there is nothing in a template that can be executed, which is why editing one is safe. Activating a
        template makes it available to pick when sending to a lead; it does not change the two automatic enquiry emails,
        which are unchanged by this release.
      </InlineMessage>

      <Panel className="mb-5 overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader title="Templates" description="Shipped with this release; edit the wording, not the purpose." />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Email templates"
            rows={rows}
            rowKey={(row) => row.key}
            empty={{ title: 'No templates', hint: 'The release ships three. If this is empty, migration 0009 has not run.' }}
            columns={[
              {
                key: 'name',
                header: 'Template',
                cell: (row) => (
                  <>
                    {manage ? (
                      <Link
                        href={`/admin/communication/templates/${encodeURIComponent(row.key)}`}
                        className="text-signal font-medium underline-offset-2 hover:underline"
                      >
                        {row.name}
                      </Link>
                    ) : (
                      <span className="text-ink font-medium">{row.name}</span>
                    )}
                    <span className="text-subtle block font-mono text-[0.78rem]">{row.key}</span>
                  </>
                ),
              },
              { key: 'purpose', header: 'Purpose', cell: (row) => row.purpose.replace(/_/g, ' ') },
              {
                key: 'languages',
                header: 'Languages',
                cell: (row) => (
                  <span className="flex flex-wrap gap-1.5">
                    <Pill tone={row.body_bn.trim() ? 'success' : 'neutral'}>বাংলা</Pill>
                    <Pill tone={row.body_en.trim() ? 'success' : 'neutral'}>English</Pill>
                  </span>
                ),
              },
              {
                key: 'state',
                header: 'State',
                cell: (row) => (row.is_active ? <Pill tone="success">active</Pill> : <Pill tone="neutral">inactive</Pill>),
              },
              { key: 'revision', header: 'Revision', align: 'right', cell: (row) => row.revision },
            ]}
          />
        </div>
      </Panel>

      <Panel padded>
        <PanelHeader
          title="Approved placeholders"
          description="The complete list. Anything else is refused when the template is saved."
        />
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.entries(PLACEHOLDERS).map(([key, meta]) => (
            <div key={key}>
              <dt className="text-heading font-mono text-[0.84rem] font-semibold">{`{{${key}}}`}</dt>
              <dd className="text-muted text-[0.86rem]">
                {meta.label} — {meta.hint}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-subtle mt-4 text-[0.84rem]">
          There is deliberately no placeholder for a phone number, a budget, a deadline or an enquiry description. A
          template is used for many people, and a field that appears in every message leaves the system in every
          message.
        </p>
      </Panel>
    </>
  );
}
