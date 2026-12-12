'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { IconColumns, IconSearch, IconSort, IconSortDown, IconSortUp } from '../icons';
import { useStoredList } from '../preferences';
import { EmptyState, LoadingState } from './feedback';

/**
 * GP-03 — the advanced data table.
 *
 * One primitive behind every list in the panel. It handles search, sorting, column
 * visibility, pagination and row actions, and it has a real answer for small screens:
 * below the `md` breakpoint each row becomes a stacked card, so nothing is lost to a
 * horizontal scrollbar at 360px.
 *
 * It is deliberately a *client-side* table over rows it is given. Every admin list but
 * inquiries is small enough to send whole, and inquiries already filters and paginates
 * on the server through URL parameters — so that screen passes `serverPaged` and this
 * component leaves searching and paging to the page rather than fighting it.
 *
 * Columns marked `customer` carry `data-customer` into the DOM, which is what the
 * screenshot mask in tests/e2e/helpers/mask.ts keys on.
 */

export type Column<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Makes the column sortable. Return a comparable primitive. */
  sortValue?: (row: T) => string | number;
  /** Included in the search match. Return the plain text behind the cell. */
  searchValue?: (row: T) => string;
  align?: 'left' | 'right';
  width?: string;
  /** Can be switched off in the column menu. Columns without it are always shown. */
  optional?: boolean;
  /** Off until the user turns it on. */
  hiddenByDefault?: boolean;
  /** Holds customer data: redacted by the evidence mask. */
  customer?: boolean;
  /** Used as the card title in the stacked small-screen layout. */
  primary?: boolean;
};

export type DataTableProps<T> = {
  /** Stable id; column visibility is remembered per table under this key. */
  tableId: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  /** Trailing actions cell, rendered outside the column model so it is never hidden. */
  rowActions?: (row: T) => React.ReactNode;
  caption: string;
  searchPlaceholder?: string;
  /** Off when the page owns search, as the inquiries screen does. */
  searchable?: boolean;
  /** Filter chips, a FilterBar or anything else that belongs above the table. */
  toolbar?: React.ReactNode;
  pageSize?: number;
  /** The page owns paging; this component then renders every row it is given. */
  serverPaged?: boolean;
  loading?: boolean;
  empty?: React.ReactNode;
};

type SortState = { id: string; dir: 'asc' | 'desc' } | null;

export default function DataTable<T>({
  tableId,
  rows,
  columns,
  rowKey,
  rowActions,
  caption,
  searchPlaceholder = 'Search',
  searchable = true,
  toolbar,
  pageSize = 25,
  serverPaged = false,
  loading = false,
  empty,
}: DataTableProps<T>) {
  const [queryText, setQueryText] = useState('');
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(0);
  const searchId = useId();

  // Column visibility. The stored list holds the ids the user turned OFF, so a column
  // added later is visible by default rather than silently hidden by a stale list.
  const [hiddenIds, setHiddenIds] = useStoredList(`rb-admin-cols-${tableId}`);
  const defaultHidden = useMemo(
    () => columns.filter((c) => c.hiddenByDefault).map((c) => c.id),
    [columns],
  );
  const hidden = useMemo(
    () => new Set(hiddenIds.length ? hiddenIds : defaultHidden),
    [hiddenIds, defaultHidden],
  );
  const visible = useMemo(
    () => columns.filter((c) => !(c.optional && hidden.has(c.id))),
    [columns, hidden],
  );

  const toggleColumn = useCallback(
    (id: string) => {
      const base = hiddenIds.length ? hiddenIds : defaultHidden;
      const next = base.includes(id) ? base.filter((c) => c !== id) : [...base, id];
      // An empty list would be read back as "use the defaults", so store a marker.
      setHiddenIds(next.length ? next : ['__none__']);
    },
    [hiddenIds, defaultHidden, setHiddenIds],
  );

  // --- search ------------------------------------------------------------
  const searched = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    if (!needle || !searchable) return rows;
    const fields = columns.filter((c) => c.searchValue);
    if (fields.length === 0) return rows;
    return rows.filter((row) => fields.some((c) => c.searchValue!(row).toLowerCase().includes(needle)));
  }, [rows, columns, queryText, searchable]);

  // --- sort --------------------------------------------------------------
  const sorted = useMemo(() => {
    if (!sort) return searched;
    const column = columns.find((c) => c.id === sort.id);
    if (!column?.sortValue) return searched;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...searched].sort((a, b) => {
      const x = column.sortValue!(a);
      const y = column.sortValue!(b);
      if (x === y) return 0;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * factor;
      return String(x).localeCompare(String(y), undefined, { numeric: true }) * factor;
    });
  }, [searched, sort, columns]);

  // --- paging ------------------------------------------------------------
  const pageCount = serverPaged ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = serverPaged ? sorted : sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const onSort = useCallback((id: string) => {
    setSort((prev) => (prev?.id !== id ? { id, dir: 'asc' } : prev.dir === 'asc' ? { id, dir: 'desc' } : null));
    setPage(0);
  }, []);

  const optional = columns.filter((c) => c.optional);
  const showToolbar = searchable || toolbar || optional.length > 0;

  return (
    <div className="ad-card overflow-hidden">
      {showToolbar ? (
        <div
          className="flex flex-wrap items-center gap-2 px-4 py-3"
          style={{ borderBottom: '1px solid var(--rb-ad-line)' }}
        >
          {searchable ? (
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <IconSearch
                size={15}
                className="text-subtle pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
              />
              <label htmlFor={searchId} className="sr-only">
                {searchPlaceholder}
              </label>
              <input
                id={searchId}
                type="search"
                className="ad-input pl-8"
                placeholder={searchPlaceholder}
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setPage(0);
                }}
              />
            </div>
          ) : null}

          {toolbar ? <div className="flex min-w-0 flex-wrap items-center gap-2">{toolbar}</div> : null}

          {optional.length > 0 ? (
            <div className="ms-auto">
              <ColumnMenu columns={optional} hidden={hidden} onToggle={toggleColumn} />
            </div>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <LoadingState rows={Math.min(pageSize, 6)} label={`Loading ${caption}`} />
      ) : pageRows.length === 0 ? (
        (empty ?? (
          <EmptyState
            title={queryText ? 'Nothing matched that search' : 'Nothing here yet'}
            hint={queryText ? 'Try a shorter search term.' : undefined}
          />
        ))
      ) : (
        <>
          {/* Wide: a real table. */}
          <div className="hidden md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{caption}</caption>
              <thead>
                <tr>
                  {visible.map((column) => (
                    <th
                      key={column.id}
                      scope="col"
                      className="ad-th"
                      style={column.width ? { width: column.width } : undefined}
                      aria-sort={
                        sort?.id === column.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
                      }
                    >
                      {column.sortValue ? (
                        <button
                          type="button"
                          onClick={() => onSort(column.id)}
                          className="inline-flex items-center gap-1.5 font-[inherit] tracking-[inherit] uppercase"
                        >
                          {column.header}
                          {sort?.id !== column.id ? (
                            <IconSort size={12} className="opacity-45" />
                          ) : sort.dir === 'asc' ? (
                            <IconSortUp size={12} />
                          ) : (
                            <IconSortDown size={12} />
                          )}
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  ))}
                  {rowActions ? (
                    <th scope="col" className="ad-th text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={rowKey(row)} className="ad-row">
                    {visible.map((column) => (
                      <td
                        key={column.id}
                        className="ad-td"
                        data-customer={column.customer ? 'true' : undefined}
                        style={column.align === 'right' ? { textAlign: 'right' } : undefined}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                    {rowActions ? (
                      <td className="ad-td text-right whitespace-nowrap">{rowActions(row)}</td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Narrow: one card per row, so there is nothing to scroll sideways. */}
          <ul className="md:hidden" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
            {pageRows.map((row) => {
              const title = visible.find((c) => c.primary) ?? visible[0];
              const rest = visible.filter((c) => c !== title);
              return (
                <li key={rowKey(row)} className="px-4 py-3.5" style={{ borderBottom: '1px solid var(--rb-ad-line)' }}>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="text-heading min-w-0 text-[0.95rem] font-semibold"
                      data-customer={title?.customer ? 'true' : undefined}
                    >
                      {title ? title.cell(row) : null}
                    </div>
                    {rowActions ? <div className="shrink-0">{rowActions(row)}</div> : null}
                  </div>
                  <dl className="mt-2 grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1.5 text-[0.86rem]">
                    {rest.map((column) => (
                      <div key={column.id} className="contents">
                        <dt className="text-subtle">{column.header}</dt>
                        <dd className="text-ink min-w-0" data-customer={column.customer ? 'true' : undefined}>
                          {column.cell(row)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {!serverPaged && pageCount > 1 ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          style={{ borderTop: '1px solid var(--rb-ad-line)' }}
        >
          <p className="text-muted text-[0.85rem]">
            {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, sorted.length)} of {sorted.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="ad-btn ad-btn-ghost"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
            >
              Previous
            </button>
            <span className="text-muted text-[0.85rem]">
              Page {safePage + 1} of {pageCount}
            </span>
            <button
              type="button"
              className="ad-btn ad-btn-ghost"
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              disabled={safePage >= pageCount - 1}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ColumnMenu<T>({
  columns,
  hidden,
  onToggle,
}: {
  columns: Column<T>[];
  hidden: Set<string>;
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const onBlur = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
  }, []);

  return (
    <div
      ref={box}
      className="relative"
      onBlur={onBlur}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="ad-btn ad-btn-ghost"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
      >
        <IconColumns size={15} />
        Columns
      </button>
      {open ? (
        <div className="ad-pop absolute right-0 z-20 mt-1.5 w-56 p-1.5">
          <p className="text-subtle px-2.5 py-1.5 text-[0.76rem] font-bold tracking-wide uppercase">
            Show columns
          </p>
          {columns.map((column) => (
            <label
              key={column.id}
              className="hover:bg-ad-hover flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[0.88rem]"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--rb-accent)]"
                checked={!hidden.has(column.id)}
                onChange={() => onToggle(column.id)}
              />
              {column.header}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
