import { FilterBar, Pagination } from '@/components/admin/kit/controls';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { auditActions, auditCount, auditEntries, type AuditOutcome } from '@/lib/access/audit';
import { requirePermission } from '@/lib/access/guard';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

const OUTCOME_TONE: Record<AuditOutcome, 'success' | 'warning' | 'danger'> = {
  ok: 'success',
  denied: 'warning',
  failed: 'danger',
};

const isOutcome = (value: unknown): value is AuditOutcome =>
  value === 'ok' || value === 'denied' || value === 'failed';

/**
 * GP-07.4 — the audit trail.
 *
 * Append-only: migration 0008 installs triggers that refuse an UPDATE outright and allow a
 * DELETE only inside a retention run that sets `rb.retention`. Nothing in the application
 * can edit an entry, including this page.
 *
 * Each entry names the actor, the action, the resource and the outcome, with one sentence
 * of context. It deliberately holds no copy of what changed: customer records, message
 * bodies, passwords, tokens and attachments are never written here. Where the previous
 * value matters, the domain keeps its own history — a lead's activity timeline, a
 * template's revisions, a redirect's revisions.
 */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; outcome?: string; page?: string }>;
}) {
  await requirePermission('audit.view');
  const params = await searchParams;

  const action = params.action && params.action !== 'all' ? params.action : undefined;
  const outcome = isOutcome(params.outcome) ? params.outcome : undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const [actions, total] = await Promise.all([auditActions(), auditCount({ action, outcome })]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const rows = await auditEntries({
    action,
    outcome,
    limit: PAGE_SIZE,
    offset: (safePage - 1) * PAGE_SIZE,
  });

  const href = (overrides: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { action: params.action, outcome: params.outcome, page: undefined, ...overrides };
    for (const [key, value] of Object.entries(merged)) {
      if (value && value !== 'all') next.set(key, value);
    }
    const qs = next.toString();
    return `/admin/security/audit${qs ? `?${qs}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who changed what, and whether it worked. Entries cannot be edited or removed from the application."
        meta={
          <Pill tone="info">
            {total} entr{total === 1 ? 'y' : 'ies'}
          </Pill>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterBar
          label="Filter by outcome"
          active={outcome ?? 'all'}
          options={[
            { value: 'all', label: 'All outcomes' },
            { value: 'ok', label: 'Succeeded' },
            { value: 'denied', label: 'Denied' },
            { value: 'failed', label: 'Failed' },
          ]}
          hrefFor={(value) => href({ outcome: value === 'all' ? undefined : value })}
        />
        {actions.length > 0 ? (
          <FilterBar
            label="Filter by action"
            active={action ?? 'all'}
            options={[
              { value: 'all', label: 'All actions' },
              ...actions.map((value) => ({ value, label: value })),
            ]}
            hrefFor={(value) => href({ action: value === 'all' ? undefined : value })}
          />
        ) : null}
      </div>

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="Entries"
            description="Newest first. Times are shown in Asia/Dhaka, the business timezone."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Administrative audit entries"
            rows={rows}
            rowKey={(row) => row.id}
            empty={{
              title: 'Nothing recorded yet',
              hint: 'Entries appear when an administrator changes access, sends a communication, or is refused something.',
            }}
            columns={[
              {
                key: 'when',
                header: 'When',
                cell: (row) => (
                  <span className="whitespace-nowrap">
                    {new Date(row.occurred_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                  </span>
                ),
              },
              {
                key: 'actor',
                header: 'Actor',
                cell: (row) => (
                  <span className="text-ink" data-customer="actor">
                    {row.actor_label}
                  </span>
                ),
              },
              { key: 'action', header: 'Action', cell: (row) => <span className="font-mono text-[0.8rem]">{row.action}</span> },
              {
                key: 'resource',
                header: 'Resource',
                cell: (row) => (
                  <span className="font-mono text-[0.8rem]">
                    {row.resource_type}
                    {row.resource_id ? `:${row.resource_id}` : ''}
                  </span>
                ),
              },
              {
                key: 'outcome',
                header: 'Outcome',
                cell: (row) => <Pill tone={OUTCOME_TONE[row.outcome]}>{row.outcome}</Pill>,
              },
              { key: 'summary', header: 'What happened', cell: (row) => row.summary },
            ]}
          />
        </div>
        <Pagination
          page={safePage}
          pageCount={pageCount}
          total={total}
          pageSize={PAGE_SIZE}
          hrefFor={(next) => href({ page: next > 1 ? String(next) : undefined })}
        />
      </Panel>

      <InlineMessage tone="info" className="mt-5">
        An entry records that something happened, not the data it happened to. No customer record, message body,
        attachment, password or token is copied here.
      </InlineMessage>
    </>
  );
}
