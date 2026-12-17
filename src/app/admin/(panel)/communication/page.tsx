import Link from 'next/link';
import { FilterBar, Pagination } from '@/components/admin/kit/controls';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { communicationCount, communicationSummary, communications } from '@/lib/comms/history';
import { lastFailureAt } from '@/lib/comms/diagnostics';
import { transportInUse } from '@/lib/comms/send';

export const dynamic = 'force-dynamic';

/**
 * GP-07.3 — the communication centre.
 *
 * The screen's job is to keep four different things visibly different: a note somebody
 * typed, a message this system handed to a mail server, a contact link somebody opened, and
 * the automatic enquiry emails. Every count on this page says which of those it is
 * counting. There is no combined "messages sent" figure, because there is no honest one.
 */

const KINDS = [
  { value: '', label: 'Everything' },
  { value: 'email', label: 'Emails' },
  { value: 'manual_log', label: 'Logged by hand' },
  { value: 'contact_link', label: 'Links opened' },
];

const STATUSES = [
  { value: '', label: 'Any outcome' },
  { value: 'accepted', label: 'Accepted by the server' },
  { value: 'failed', label: 'Refused' },
  { value: 'no_recipient', label: 'No address' },
  { value: 'not_applicable', label: 'Nothing transmitted' },
];

function statusPill(row: { kind: string; delivery_status: string; transport: string }) {
  if (row.kind !== 'email') return <Pill tone="neutral">nothing sent</Pill>;
  switch (row.delivery_status) {
    case 'accepted':
      return <Pill tone={row.transport === 'mock' ? 'info' : 'success'}>{row.transport === 'mock' ? 'recorded only' : 'accepted'}</Pill>;
    case 'failed':
      return <Pill tone="danger">refused</Pill>;
    case 'no_recipient':
      return <Pill tone="warning">no address</Pill>;
    case 'not_configured':
      return <Pill tone="warning">no mail server</Pill>;
    default:
      return <Pill tone="neutral">{row.delivery_status}</Pill>;
  }
}

export default async function CommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; status?: string; page?: string; saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('comms.view');
  const params = await searchParams;
  const kind = KINDS.some((k) => k.value === params.kind) ? params.kind || undefined : undefined;
  const status = STATUSES.some((s) => s.value === params.status) ? params.status || undefined : undefined;
  const page = Math.max(Number(params.page) || 1, 1);
  const pageSize = 40;

  const filters = { viewer: identity, kind, status, page, pageSize };
  const [rows, total, summary, failureAt] = await Promise.all([
    communications(filters),
    communicationCount(filters),
    communicationSummary(identity),
    lastFailureAt(),
  ]);

  const accepted = summary.emails.accepted ?? 0;
  const failed = summary.emails.failed ?? 0;
  const automaticSent = summary.automatic.sent ?? 0;
  const automaticFailed = (summary.automatic.failed ?? 0) + (summary.automatic.not_configured ?? 0);

  const hrefFor = (next: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    const merged = { kind, status, ...next };
    for (const [key, value] of Object.entries(merged)) if (value) query.set(key, value);
    const text = query.toString();
    return text ? `/admin/communication?${text}` : '/admin/communication';
  };

  return (
    <>
      <PageHeader
        title="Communication"
        description="What was said to a lead, by whom, and what actually happened to it."
        meta={
          <>
            <Pill tone="info">{transportInUse() === 'mock' ? 'live sending off' : 'live sending on'}</Pill>
            {summary.unresolvedFailures > 0 ? <Pill tone="danger">{summary.unresolvedFailures} unresolved failure{summary.unresolvedFailures === 1 ? '' : 's'}</Pill> : null}
          </>
        }
        actions={
          <Link href="/admin/communication/diagnostics" className="ad-btn ad-btn-ghost">
            Delivery diagnostics
          </Link>
        }
      />

      {params.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {params.error}
        </InlineMessage>
      ) : params.saved ? (
        <InlineMessage tone="success" className="mb-5">
          {params.saved}
        </InlineMessage>
      ) : null}

      <InlineMessage tone="info">
        &ldquo;Accepted&rdquo; means a mail server took the message and said it would deliver it. It is not confirmation
        that anything reached an inbox, and nothing in this panel can confirm that. A logged call or meeting is somebody
        writing down what they did. An opened link is exactly that: clicking a WhatsApp or phone link opens that
        application and sends nothing from here.
      </InlineMessage>

      {/* The GP-03 metric card, reused rather than re-styled. Each label names what is
          being counted, because four different things are being counted. */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Emails this panel sent"
          value={accepted}
          hint={
            transportInUse() === 'mock'
              ? 'Recorded against their leads. Live sending is off, so none of them left this installation.'
              : 'Accepted by the mail server. Inbox delivery is not observable from here.'
          }
        />
        <MetricCard
          label="Refused by the server"
          value={failed}
          hint={failureAt ? `Most recent ${new Date(failureAt).toLocaleString('en-GB')}.` : 'Nothing has been refused.'}
        />
        <MetricCard
          label="Logged by hand"
          value={summary.manualLogs}
          hint={`Calls, meetings and messages that happened outside this system. ${summary.contactLinks} contact link${summary.contactLinks === 1 ? '' : 's'} opened.`}
        />
        <MetricCard
          label="Automatic enquiry emails"
          value={automaticSent}
          hint={`The acknowledgement and the internal alert, counted separately because the system sent them, not a person.${automaticFailed > 0 ? ` ${automaticFailed} did not go out.` : ''}`}
        />
      </div>

      <Panel className="overflow-hidden">
        <div className="space-y-3 p-5 pb-0">
          <PanelHeader title="History" description={`${total} record${total === 1 ? '' : 's'} in your scope.`} />
          <FilterBar options={KINDS} active={kind ?? ''} hrefFor={(value) => hrefFor({ kind: value, page: undefined })} label="Kind" />
          <FilterBar
            options={STATUSES}
            active={status ?? ''}
            hrefFor={(value) => hrefFor({ status: value, page: undefined })}
            label="Outcome"
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Communication history"
            rows={rows}
            rowKey={(row) => String(row.id)}
            empty={{
              title: 'Nothing recorded yet',
              hint: 'A communication appears here when somebody sends an email from a lead, logs a call, or opens a contact link.',
            }}
            columns={[
              {
                key: 'when',
                header: 'When',
                cell: (row) => (
                  <>
                    <span>{new Date(row.occurred_at).toLocaleDateString('en-GB')}</span>
                    <span className="text-subtle block text-[0.78rem]">
                      {new Date(row.occurred_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </>
                ),
              },
              {
                key: 'lead',
                header: 'Lead',
                customer: true,
                cell: (row) =>
                  row.inquiry_id ? (
                    <Link href={`/admin/leads/${row.inquiry_id}`} className="text-signal font-medium underline-offset-2 hover:underline">
                      {row.ref_code ?? `#${row.inquiry_id}`}
                    </Link>
                  ) : (
                    <span className="text-subtle">lead removed</span>
                  ),
              },
              {
                key: 'what',
                header: 'What happened',
                cell: (row) => (
                  <>
                    <span className="text-ink">
                      {row.kind === 'email' ? row.subject || 'Email' : row.subject || row.channel}
                    </span>
                    <span className="text-subtle block text-[0.78rem]">
                      {row.kind === 'email' ? `${row.template_key ?? 'no template'} · ${row.locale}` : row.channel}
                    </span>
                  </>
                ),
              },
              { key: 'by', header: 'By', cell: (row) => row.actor_label || '—' },
              { key: 'status', header: 'Outcome', cell: (row) => statusPill(row) },
              {
                key: 'why',
                header: 'Detail',
                cell: (row) =>
                  row.failure_category ? <span className="text-danger text-[0.82rem]">{row.failure_category}</span> : <span className="text-subtle">—</span>,
              },
            ]}
          />
        </div>
        <Pagination
          page={page}
          pageCount={Math.max(1, Math.ceil(total / pageSize))}
          total={total}
          pageSize={pageSize}
          hrefFor={(next) => hrefFor({ page: String(next) })}
        />
      </Panel>
    </>
  );
}
