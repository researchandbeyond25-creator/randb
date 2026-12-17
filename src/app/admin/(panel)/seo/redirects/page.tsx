import { deleteRedirect, saveRedirect, toggleRedirect } from '@/app/admin/seo-actions';
import { Field, FormGrid, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { can } from '@/lib/access/session';
import { redirectProblems, type RedirectRow } from '@/lib/seo/redirects';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — the redirect registry.
 *
 * The page states three things an owner needs to know and would otherwise have to infer:
 * a redirect fires only when nothing else matches; it can only point at this site; and the
 * status code sent is 308 or 307, the method-preserving equivalents of 301 and 302.
 */
export default async function RedirectsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('seo.view');
  const flash = await searchParams;
  const manage = can(identity, 'seo.redirects');

  const [rows, problems] = await Promise.all([
    query<RedirectRow>('SELECT * FROM url_redirects ORDER BY is_enabled DESC, source_path'),
    redirectProblems(),
  ]);

  return (
    <>
      <PageHeader
        title="Redirects"
        description="Where a moved URL now goes."
        meta={
          <>
            <Pill tone="info">{rows.filter((r) => r.is_enabled).length} live</Pill>
            {problems.length > 0 ? <Pill tone="warning">{problems.length} to look at</Pill> : null}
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

      <InlineMessage tone="info">
        A redirect is applied only after a request has failed to match a page, so one can never shadow a real page, the
        admin panel, the API or an asset. The destination must be a path on this site — the database refuses an
        address anywhere else, which is what stops this from becoming an open redirect. A permanent rule sends 308 and
        a temporary one sends 307: the method-preserving equivalents of 301 and 302, and what a crawler reads the same
        way.
      </InlineMessage>

      {problems.length > 0 ? (
        <Panel padded className="mb-5">
          <PanelHeader title="Problems" description="Found by comparing the rules against each other." />
          <ul className="mt-3 space-y-2">
            {problems.map((problem) => (
              <li key={`${problem.kind}:${problem.source}`} className="flex flex-wrap items-start gap-2.5">
                <Pill tone={problem.kind === 'loop' || problem.kind === 'self' ? 'danger' : 'warning'}>{problem.kind}</Pill>
                <span className="text-muted min-w-[16rem] flex-1 text-[0.86rem]">{problem.detail}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {manage ? (
        <Panel padded className="mb-5">
          <PanelHeader title="Add a redirect" description="Both paths are on this site and start with a slash." />
          <form action={saveRedirect} className="mt-4">
            <FormGrid>
              <Field label="Old path" name="source_path" required hint="The address that no longer exists, e.g. /old-service.">
                <input
                  {...fieldProps('source_path', { required: true, hint: true })}
                  type="text"
                  maxLength={300}
                  className="ad-input font-mono text-[0.84rem]"
                  placeholder="/old-service"
                />
              </Field>
              <Field label="New path" name="destination" required hint="Where a visitor should land instead.">
                <input
                  {...fieldProps('destination', { required: true, hint: true })}
                  type="text"
                  maxLength={300}
                  className="ad-input font-mono text-[0.84rem]"
                  placeholder="/services/data-analysis"
                />
              </Field>
              <Field label="Kind" name="status_code">
                <select {...fieldProps('status_code')} className="ad-input" defaultValue="301">
                  <option value="301">Permanent — the page has moved for good (sent as 308)</option>
                  <option value="302">Temporary — it will come back (sent as 307)</option>
                </select>
              </Field>
              <Field label="Note" name="note" optionalNote hint="Why this exists. Useful in a year.">
                <input {...fieldProps('note', { hint: true })} type="text" maxLength={300} className="ad-input" />
              </Field>
            </FormGrid>
            <div className="mt-4 flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" name="is_enabled" defaultChecked className="h-4 w-4 accent-[var(--rb-accent)]" />
                <span className="text-ink text-[0.9rem]">Live immediately</span>
              </label>
              <button type="submit" className="ad-btn ad-btn-primary">
                Add redirect
              </button>
            </div>
          </form>
        </Panel>
      ) : (
        <InlineMessage tone="info">
          You can see the redirects, but not change them. That needs the &ldquo;Manage redirects&rdquo; permission.
        </InlineMessage>
      )}

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader title="Rules" description="Newest state first; a disabled rule is kept but does nothing." />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Redirect rules"
            rows={rows}
            rowKey={(row) => String(row.id)}
            empty={{
              title: 'No redirects',
              hint: 'A URL that matches no page returns "page not found", which is the correct answer until a page actually moves.',
            }}
            columns={[
              {
                key: 'source',
                header: 'From',
                cell: (row) => <span className="font-mono text-[0.82rem]">{row.source_path}</span>,
              },
              {
                key: 'destination',
                header: 'To',
                cell: (row) => <span className="font-mono text-[0.82rem]">{row.destination}</span>,
              },
              {
                key: 'kind',
                header: 'Kind',
                cell: (row) => (
                  <Pill tone="neutral">
                    {row.status_code === 301 || row.status_code === 308 ? 'permanent (308)' : 'temporary (307)'}
                  </Pill>
                ),
              },
              {
                key: 'state',
                header: 'State',
                cell: (row) => (row.is_enabled ? <Pill tone="success">live</Pill> : <Pill tone="neutral">off</Pill>),
              },
              {
                key: 'hits',
                header: 'Used',
                align: 'right',
                cell: (row) =>
                  Number(row.hit_count) > 0 ? (
                    <>
                      <span>{Number(row.hit_count)}</span>
                      <span className="text-subtle block text-[0.78rem]">
                        {row.last_hit_at ? new Date(row.last_hit_at).toLocaleDateString('en-GB') : ''}
                      </span>
                    </>
                  ) : (
                    <span className="text-subtle">never</span>
                  ),
              },
              {
                key: 'actions',
                header: '',
                cell: (row) =>
                  manage ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <form action={toggleRedirect}>
                        <input type="hidden" name="id" value={row.id} />
                        <button type="submit" className="ad-btn ad-btn-ghost">
                          {row.is_enabled ? 'Disable' : 'Enable'}
                        </button>
                      </form>
                      <form action={deleteRedirect}>
                        <input type="hidden" name="id" value={row.id} />
                        <button type="submit" className="ad-btn ad-btn-danger">
                          Delete
                        </button>
                      </form>
                    </span>
                  ) : null,
              },
            ]}
          />
        </div>
      </Panel>
    </>
  );
}
