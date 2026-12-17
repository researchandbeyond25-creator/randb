import Link from 'next/link';
import { EmptyState } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { operationsWarnings, type OperationsWarning } from '@/lib/bi/report';

export const dynamic = 'force-dynamic';

const TONE: Record<OperationsWarning['severity'], 'info' | 'warning' | 'danger'> = {
  info: 'info',
  warning: 'warning',
  critical: 'danger',
};

const LABEL: Record<OperationsWarning['severity'], string> = {
  info: 'Worth knowing',
  warning: 'Needs attention',
  critical: 'Fix now',
};

/**
 * GP-07.1 — operations health.
 *
 * Every entry on this page is produced by a query against this installation, so each one
 * can be opened and checked. Nothing is a generic recommendation, and nothing here states
 * a production status: this process has only ever seen the local database, so a clean page
 * means "nothing wrong was found here", not "production is healthy".
 */
export default async function OperationsReportPage() {
  await requirePermission('reports.view');
  const warnings = await operationsWarnings();

  const bySeverity = (severity: OperationsWarning['severity']) => warnings.filter((w) => w.severity === severity);
  const groups: OperationsWarning['severity'][] = ['critical', 'warning', 'info'];

  return (
    <>
      <PageHeader
        title="Operations health"
        description="Configuration and workflow problems found in this installation, each one computed from its own query."
        meta={
          warnings.length === 0 ? (
            <Pill tone="success">Nothing found</Pill>
          ) : (
            <>
              {bySeverity('critical').length > 0 ? (
                <Pill tone="danger">{bySeverity('critical').length} to fix now</Pill>
              ) : null}
              {bySeverity('warning').length > 0 ? (
                <Pill tone="warning">{bySeverity('warning').length} needing attention</Pill>
              ) : null}
              {bySeverity('info').length > 0 ? <Pill tone="info">{bySeverity('info').length} to know</Pill> : null}
            </>
          )
        }
      />

      {warnings.length === 0 ? (
        <Panel padded>
          <EmptyState
            title="No problems found"
            hint="Every check this page runs came back clean against the local database. That is not a statement about the production environment, which this process has never contacted."
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          {groups.map((severity) => {
            const rows = bySeverity(severity);
            if (rows.length === 0) return null;
            return (
              <Panel key={severity} padded>
                <PanelHeader title={LABEL[severity]} description={`${rows.length} found.`} />
                <ul className="mt-3 space-y-3">
                  {rows.map((warning) => (
                    <li
                      key={warning.key}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-[10px] border p-3.5"
                      style={{ borderColor: 'var(--rb-ad-line)' }}
                    >
                      <div className="min-w-[16rem] flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Pill tone={TONE[warning.severity]}>{LABEL[warning.severity]}</Pill>
                          <span className="text-ink text-[0.95rem] font-medium">{warning.title}</span>
                        </div>
                        <p className="text-muted mt-1.5 text-[0.86rem] leading-relaxed">{warning.detail}</p>
                      </div>
                      {warning.href ? (
                        <Link href={warning.href} className="ad-btn ad-btn-ghost">
                          Open
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Panel>
            );
          })}
        </div>
      )}

      <Panel padded className="mt-5">
        <PanelHeader
          title="What this page does not check"
          description="So its silence is not read as assurance."
        />
        <ul className="text-muted mt-3 space-y-2 text-[0.88rem] leading-relaxed">
          <li>
            <strong className="text-ink">The production environment.</strong> Every figure comes from the database this
            process is connected to. No production database, storage bucket or mail server is contacted.
          </li>
          <li>
            <strong className="text-ink">Scheduled cleanup.</strong> Retention policies are recorded, but no scheduler
            runs them. Nothing is deleted automatically, and this page does not claim otherwise.
          </li>
          <li>
            <strong className="text-ink">Inbox delivery.</strong> A communication counted as accepted was accepted by a
            transport. Whether it reached an inbox is not knowable from here.
          </li>
          <li>
            <strong className="text-ink">Search engine indexing.</strong> SEO warnings describe this site&rsquo;s own
            metadata. No external search engine is queried, so no indexing status is reported.
          </li>
        </ul>
      </Panel>
    </>
  );
}
