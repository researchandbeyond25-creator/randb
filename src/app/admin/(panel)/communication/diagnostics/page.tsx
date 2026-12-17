import { InlineMessage } from '@/components/admin/kit/feedback';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { deliveryDiagnostics, type DiagnosticState } from '@/lib/comms/diagnostics';

export const dynamic = 'force-dynamic';

/**
 * GP-07.3 — delivery diagnostics.
 *
 * No credential, host name or user name is displayed. No connection is opened to any mail
 * server: there is no "send a test message" button, because that would be an outbound
 * request to a third party, which this batch does not authorise. Every check below reads
 * configuration or this system's own records.
 */

const TONE: Record<DiagnosticState, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  verified: 'success',
  configured: 'info',
  missing: 'warning',
  production: 'neutral',
  deferred: 'neutral',
};

const WORDING: Record<DiagnosticState, string> = {
  verified: 'verified here',
  configured: 'configured, not tested',
  missing: 'not configured',
  production: 'production only',
  deferred: 'not observable',
};

export default async function DeliveryDiagnosticsPage() {
  await requirePermission('comms.view');
  const { checks, failures, recent, automatic } = await deliveryDiagnostics();

  return (
    <>
      <PageHeader
        title="Delivery diagnostics"
        description="Whether mail is configured, and what happened to what this system tried to send."
      />

      <InlineMessage tone="info">
        Nothing on this page reveals a mail server address, a user name or a password, and nothing on it opens a
        connection to a mail server. &ldquo;Configured&rdquo; means a setting is present — not that the server accepts
        mail from this deployment. Testing that needs an actual send, which would be a real message to a real person and
        is not authorised here.
      </InlineMessage>

      <Panel padded className="mb-5">
        <PanelHeader title="Configuration" description="Read from the environment this process was started with." />
        <ul className="mt-4 space-y-4">
          {checks.map((check) => (
            <li key={check.key} className="border-t pt-4 first:border-0 first:pt-0" style={{ borderColor: 'var(--rb-ad-line)' }}>
              <div className="flex flex-wrap items-center gap-2.5">
                <Pill tone={TONE[check.state]}>{WORDING[check.state]}</Pill>
                <span className="text-heading font-semibold">{check.label}</span>
              </div>
              <p className="text-muted mt-1.5 text-[0.88rem]">{check.detail}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="overflow-hidden">
          <div className="p-5 pb-0">
            <PanelHeader
              title="Individual sends"
              description="Messages an administrator composed, by what happened to them."
            />
          </div>
          <div className="mt-4">
            <ReportTable
              caption="Individual send outcomes"
              rows={recent}
              rowKey={(row) => row.status}
              empty={{ title: 'Nothing sent yet', hint: 'An individual send is composed from a lead.' }}
              columns={[
                { key: 'status', header: 'Outcome', cell: (row) => row.status.replace(/_/g, ' ') },
                { key: 'n', header: 'Count', align: 'right', cell: (row) => row.n },
              ]}
            />
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="p-5 pb-0">
            <PanelHeader
              title="Automatic enquiry emails"
              description="The acknowledgement and the internal alert, from their own table."
            />
          </div>
          <div className="mt-4">
            <ReportTable
              caption="Automatic email outcomes"
              rows={automatic}
              rowKey={(row) => row.status}
              empty={{ title: 'No enquiry emails recorded', hint: 'One row is written per enquiry per email type.' }}
              columns={[
                {
                  key: 'status',
                  header: 'Outcome',
                  cell: (row) => (row.status === 'sent' ? 'accepted by the server' : row.status.replace(/_/g, ' ')),
                },
                { key: 'n', header: 'Count', align: 'right', cell: (row) => row.n },
              ]}
            />
          </div>
        </Panel>
      </div>

      {failures.length > 0 ? (
        <Panel className="mt-5 overflow-hidden">
          <div className="p-5 pb-0">
            <PanelHeader title="Failures by category" description="Classified from the transport error, not quoted verbatim." />
          </div>
          <div className="mt-4">
            <ReportTable
              caption="Failure categories"
              rows={failures}
              rowKey={(row) => row.failure_category || 'unknown'}
              empty={{ title: 'No failures' }}
              columns={[
                { key: 'category', header: 'Category', cell: (row) => (row.failure_category || 'unclassified').replace(/_/g, ' ') },
                { key: 'n', header: 'Count', align: 'right', cell: (row) => row.n },
                {
                  key: 'last',
                  header: 'Most recent',
                  cell: (row) => (row.last_at ? new Date(row.last_at).toLocaleString('en-GB') : '—'),
                },
              ]}
            />
          </div>
        </Panel>
      ) : null}
    </>
  );
}
