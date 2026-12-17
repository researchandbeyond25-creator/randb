import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { EmptyState } from '@/components/admin/kit/feedback';
import { FilterBar, Pagination, SearchField } from '@/components/admin/kit/controls';
import { IconBriefcase } from '@/components/admin/icons';
import { listRecords } from '@/lib/cms/records';
import { entityByKey } from '@/lib/cms/schema';
import { formatDateTime } from '@/lib/format';

/**
 * GP-04 — the list screen every business module shares.
 *
 * Products, projects, case studies, industries, technology groups, why-us points, team
 * members, capabilities and announcements all use this one screen, driven by the entity
 * descriptions in `src/lib/cms/schema.ts`. That is what the brief's "consistent
 * management experiences across all new modules" means in practice: there is one list,
 * one search, one status filter and one publication badge, so they cannot drift apart.
 *
 * Archived records are out of the default view and never deleted by it. Deletion is
 * offered only on the record itself, and only where nothing can reference it.
 */

export const dynamic = 'force-dynamic';

const STATE_TONE = {
  draft: 'neutral',
  published: 'success',
  'published-with-changes': 'warning',
  archived: 'neutral',
} as const;

const STATE_LABEL = {
  draft: 'Draft',
  published: 'On the website',
  'published-with-changes': 'Changes not published',
  archived: 'Archived',
} as const;

type Params = { q?: string; status?: string; page?: string; saved?: string; deleted?: string; error?: string };

function cell(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? String(value.length) : '—';
  const text = String(value);
  return text.trim() ? text : '—';
}

export default async function ContentListPage({
  params,
  searchParams,
}: {
  params: Promise<{ entity: string }>;
  searchParams: Promise<Params>;
}) {
  await requirePermission('content.view');
  const { entity } = await params;
  const def = entityByKey(entity);
  if (!def) notFound();

  const q = await searchParams;
  const base = `/admin/content/${def.key}`;
  const result = await listRecords(def, {
    search: q.q,
    status: q.status,
    page: Number(q.page) || 1,
  });

  const hrefWith = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ q: q.q, status: q.status, page: q.page, ...patch })) {
      if (value) next.set(key, String(value));
    }
    const qs = next.toString();
    return qs ? `${base}?${qs}` : base;
  };

  return (
    <>
      <PageHeader
        title={def.plural}
        description={def.description}
        meta={
          <span className="text-muted text-[0.86rem]">
            {result.counts.all ?? 0} record{(result.counts.all ?? 0) === 1 ? '' : 's'} ·{' '}
            {result.counts.published ?? 0} on the website
          </span>
        }
        actions={
          <LinkButton href={`${base}/new`} variant="primary">
            Add {def.singular.toLowerCase()}
          </LinkButton>
        }
      />
      <Flash saved={q.saved} deleted={q.deleted} error={q.error} />

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <form method="get" className="min-w-[14rem] flex-1">
            {q.status ? <input type="hidden" name="status" value={q.status} /> : null}
            <SearchField
              name="q"
              label={`Search ${def.plural.toLowerCase()}`}
              defaultValue={q.q ?? ''}
              placeholder={`Search ${def.plural.toLowerCase()}`}
            />
          </form>
          <FilterBar
            label="Filter by status"
            active={q.status ?? ''}
            options={[
              { value: '', label: 'Current', count: result.counts.all ?? 0 },
              { value: 'draft', label: 'Drafts', count: result.counts.draft ?? 0 },
              { value: 'published', label: 'On the website', count: result.counts.published ?? 0 },
              { value: 'archived', label: 'Archived', count: result.counts.archived ?? 0 },
            ]}
            hrefFor={(value) => hrefWith({ status: value, page: undefined })}
          />
        </div>

        {!result.rows.length ? (
          <EmptyState
            icon={<IconBriefcase size={22} />}
            title={q.q || q.status ? 'Nothing matches' : `No ${def.plural.toLowerCase()} yet`}
            hint={
              q.q || q.status
                ? 'Try a different search or status.'
                : `Add one, then publish it. The ${def.plural.toLowerCase()} section appears on the website as soon as the first record is published.`
            }
            href={q.q || q.status ? undefined : `${base}/new`}
            cta={q.q || q.status ? undefined : `Add ${def.singular.toLowerCase()}`}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  {def.listColumns.map((col) => (
                    <th key={col.name} className={`ad-th ${col.optional ? 'hidden lg:table-cell' : ''}`}>
                      {col.label}
                    </th>
                  ))}
                  <th className="ad-th">Status</th>
                  <th className="ad-th hidden lg:table-cell">Last changed</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.id}>
                    {def.listColumns.map((col) => (
                      <td key={col.name} className={`ad-td ${col.optional ? 'hidden lg:table-cell' : ''}`}>
                        {col.primary ? (
                          <Link href={`${base}/${row.id}`} className="font-semibold underline">
                            {cell(row[col.name]) === '—'
                              ? `Untitled ${def.singular.toLowerCase()} #${row.id}`
                              : cell(row[col.name])}
                          </Link>
                        ) : (
                          cell(row[col.name])
                        )}
                      </td>
                    ))}
                    <td className="ad-td">
                      <span className="flex flex-wrap gap-1.5">
                        <Pill tone={STATE_TONE[row.state]}>{STATE_LABEL[row.state]}</Pill>
                        {def.hasFeatured && row.is_featured === true ? <Pill tone="accent">Featured</Pill> : null}
                      </span>
                    </td>
                    <td className="ad-td hidden lg:table-cell">{formatDateTime(row.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={result.page}
          pageCount={result.pages}
          total={result.total}
          pageSize={result.perPage}
          hrefFor={(p) => hrefWith({ page: String(p) })}
        />
      </Panel>

      {def.publicPath ? (
        <PanelHeader
          title="On the website"
          description={`Published ${def.plural.toLowerCase()} appear on the homepage and at ${def.publicPath} (and ${'/en' + def.publicPath}).`}
        />
      ) : null}
    </>
  );
}
