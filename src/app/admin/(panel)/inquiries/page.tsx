import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { FilterBar, Pagination, SearchField } from '@/components/admin/kit/controls';
import { EmptyState } from '@/components/admin/kit/feedback';
import { PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { StatusPill } from '@/components/admin/kit/status';
import { IconFile } from '@/components/icons';
import { query, queryOne } from '@/lib/db';
import { formatDate, formatDateTime } from '@/lib/format';
import { BUDGET_RANGES, INQUIRY_STATUSES, labelOf } from '@/lib/options';

/**
 * GP-03 — project requests.
 *
 * Filtering, searching and paging stay in SQL exactly as before: this list is the one
 * that grows without limit, and sending it to the browser to filter there would get
 * slower with every inquiry. What changed is the surface — shared FilterBar, SearchField
 * and Pagination, status counts next to each filter, and a card layout below `md` so
 * the table no longer needs an 800px horizontal scroll on a phone.
 *
 * Client identity is marked with `data-customer`, which the screenshot mask redacts.
 */

const PAGE_SIZE = 20;

type Row = {
  id: number;
  ref_code: string;
  name: string;
  email: string;
  service_title: string;
  budget_range: string;
  deadline: string | null;
  status: string;
  created_at: Date;
  file_count: number;
};

type StatusCounts = { total: number; pending: number; in_review: number; completed: number };

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const status = INQUIRY_STATUSES.some((s) => s.value === params.status) ? params.status! : '';
  const search = (params.q ?? '').trim();
  const page = Math.max(1, Number(params.page) || 1);

  const where: string[] = [];
  const values: unknown[] = [];
  if (status) {
    values.push(status);
    where.push(`status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    where.push(
      `(ref_code ILIKE $${values.length} OR name ILIKE $${values.length} OR email ILIKE $${values.length} OR phone ILIKE $${values.length})`,
    );
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  // Counts for the filter chips use the search term but not the status, so each chip
  // shows how many the current search would find under that status.
  const countValues = search ? [`%${search}%`] : [];
  const countWhere = search
    ? 'WHERE (ref_code ILIKE $1 OR name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1)'
    : '';

  const [totalRow, counts] = await Promise.all([
    queryOne<{ n: number }>(`SELECT COUNT(*)::int AS n FROM inquiries ${whereSql}`, values),
    queryOne<StatusCounts>(
      `SELECT COUNT(*)::int                                      AS total,
              COUNT(*) FILTER (WHERE status = 'pending')::int    AS pending,
              COUNT(*) FILTER (WHERE status = 'in_review')::int  AS in_review,
              COUNT(*) FILTER (WHERE status = 'completed')::int  AS completed
         FROM inquiries ${countWhere}`,
      countValues,
    ),
  ]);

  const total = totalRow?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);

  const rows = await query<Row>(
    `SELECT i.id, i.ref_code, i.name, i.email, i.service_title, i.budget_range, i.deadline, i.status, i.created_at,
            (SELECT COUNT(*)::int FROM inquiry_files f WHERE f.inquiry_id = i.id) AS file_count
       FROM inquiries i ${whereSql}
      ORDER BY i.created_at DESC
      LIMIT ${PAGE_SIZE} OFFSET ${(current - 1) * PAGE_SIZE}`,
    values,
  );

  const linkFor = (overrides: Record<string, string>) => {
    const next = new URLSearchParams();
    if (status) next.set('status', status);
    if (search) next.set('q', search);
    for (const [key, value] of Object.entries(overrides)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    return qs ? `/admin/inquiries?${qs}` : '/admin/inquiries';
  };

  const countFor = (value: string) =>
    value === ''
      ? (counts?.total ?? 0)
      : value === 'pending'
        ? (counts?.pending ?? 0)
        : value === 'in_review'
          ? (counts?.in_review ?? 0)
          : (counts?.completed ?? 0);

  return (
    <>
      <PageHeader
        title="Project requests"
        description="Requests submitted through the website form."
        meta={
          <span className="text-muted text-[0.86rem]">
            {total} request{total === 1 ? '' : 's'}
            {status || search ? ' matching this view' : ' in total'}
          </span>
        }
      />

      <Panel className="mb-5 p-3.5">
        <form action="/admin/inquiries" className="flex flex-wrap items-center gap-3">
          <FilterBar
            label="Filter by status"
            active={status}
            hrefFor={(value) => linkFor({ status: value, page: '' })}
            options={[
              { value: '', label: 'All', count: countFor('') },
              ...INQUIRY_STATUSES.map((option) => ({
                value: option.value,
                label: option.label,
                count: countFor(option.value),
              })),
            ]}
          />
          <div className="flex w-full min-w-0 justify-end sm:ms-auto sm:w-auto sm:flex-1">
            <SearchField
              label="Search project requests"
              placeholder="Name, email, phone or reference"
              defaultValue={search}
              hidden={{ status: status || undefined }}
            />
          </div>
        </form>
      </Panel>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title="No requests match this view"
            hint={
              search || status
                ? 'Try clearing the filter or searching for something shorter.'
                : 'New requests from the website form appear here.'
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">Project requests</caption>
                <thead>
                  <tr>
                    <th scope="col" className="ad-th">
                      Reference
                    </th>
                    <th scope="col" className="ad-th">
                      Client
                    </th>
                    <th scope="col" className="ad-th">
                      Service
                    </th>
                    <th scope="col" className="ad-th">
                      Budget
                    </th>
                    <th scope="col" className="ad-th">
                      Deadline
                    </th>
                    <th scope="col" className="ad-th">
                      Status
                    </th>
                    <th scope="col" className="ad-th">
                      Received
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="ad-row">
                      <td className="ad-td whitespace-nowrap">
                        <Link href={`/admin/inquiries/${row.id}`} className="text-heading font-semibold hover:underline">
                          {row.ref_code}
                        </Link>
                        {row.file_count > 0 ? (
                          <span className="text-subtle ms-2 inline-flex items-center gap-1 text-[0.75rem]">
                            <IconFile size={12} />
                            {row.file_count}
                          </span>
                        ) : null}
                      </td>
                      <td className="ad-td" data-customer="true">
                        <span className="text-ink block font-medium">{row.name}</span>
                        <span className="text-subtle block text-[0.78rem]">{row.email}</span>
                      </td>
                      <td className="ad-td max-w-[15rem] truncate">{row.service_title || '—'}</td>
                      <td className="ad-td whitespace-nowrap">{labelOf(BUDGET_RANGES, row.budget_range) || '—'}</td>
                      <td className="ad-td whitespace-nowrap">{formatDate(row.deadline) || '—'}</td>
                      <td className="ad-td">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="ad-td text-muted whitespace-nowrap">{formatDateTime(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="md:hidden">
              {rows.map((row) => (
                <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <Link href={`/admin/inquiries/${row.id}`} className="hover:bg-ad-hover block px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-heading font-semibold">{row.ref_code}</span>
                      <StatusPill status={row.status} />
                    </div>
                    <p className="text-ink mt-1 text-[0.88rem] font-medium" data-customer="true">
                      {row.name}
                    </p>
                    <p className="text-muted mt-0.5 text-[0.84rem]">{row.service_title || 'No service chosen'}</p>
                    <p className="text-subtle mt-0.5 text-[0.8rem]">
                      {labelOf(BUDGET_RANGES, row.budget_range) || 'No budget given'} ·{' '}
                      {formatDateTime(row.created_at)}
                      {row.file_count > 0 ? ` · ${row.file_count} file${row.file_count === 1 ? '' : 's'}` : ''}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <Pagination
          page={current}
          pageCount={pages}
          total={total}
          pageSize={PAGE_SIZE}
          hrefFor={(n) => linkFor({ page: String(n) })}
        />
      </Panel>
    </>
  );
}
