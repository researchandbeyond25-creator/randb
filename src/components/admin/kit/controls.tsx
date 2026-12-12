import Link from 'next/link';
import { IconSearch } from '../icons';

/**
 * GP-03 — URL-driven list controls.
 *
 * These are server components for the screens whose filtering happens in SQL: the
 * state lives in the query string, so a filtered list is linkable, survives a reload
 * and works with the back button. DataTable's own search and paging are for lists
 * sent to the browser whole; the two are not meant to be combined on one screen.
 */

export function SearchField({
  name = 'q',
  defaultValue = '',
  placeholder = 'Search',
  label,
  hidden,
}: {
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  label: string;
  /** Other query parameters to carry through the submit, e.g. the active status. */
  hidden?: Record<string, string | undefined>;
}) {
  return (
    // w-full rather than flex-1: on a narrow screen the field must drop onto its own
    // line below the filter chips. With flex-1 it stayed on the chip row with a
    // flex-basis of zero and its Search button pushed past the viewport edge.
    <div className="flex w-full min-w-0 items-center gap-2 sm:max-w-sm">
      {Object.entries(hidden ?? {}).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <div className="relative min-w-0 flex-1">
        <IconSearch size={15} className="text-subtle pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2" />
        <label htmlFor={`field-${name}`} className="sr-only">
          {label}
        </label>
        <input
          id={`field-${name}`}
          name={name}
          type="search"
          defaultValue={defaultValue}
          placeholder={placeholder}
          className="ad-input pl-8"
        />
      </div>
      <button type="submit" className="ad-btn ad-btn-ghost">
        Search
      </button>
    </div>
  );
}

export type FilterOption = { value: string; label: string; count?: number };

/** Filter chips as links, so each state has its own URL. */
export function FilterBar({
  options,
  active,
  hrefFor,
  label,
}: {
  options: FilterOption[];
  active: string;
  hrefFor: (value: string) => string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap items-center gap-1.5">
      {options.map((option) => {
        const on = option.value === active;
        return (
          <Link
            key={option.value}
            href={hrefFor(option.value)}
            aria-current={on ? 'true' : undefined}
            data-on={on ? 'true' : 'false'}
            className="ad-chip"
          >
            {option.label}
            {typeof option.count === 'number' ? <span className="ad-chip-count">{option.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pagination for a server-paged list. Renders nothing for a single page. */
export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      style={{ borderTop: '1px solid var(--rb-ad-line)' }}
    >
      <p className="text-muted text-[0.85rem]">
        {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} rel="prev" className="ad-btn ad-btn-ghost">
            Previous
          </Link>
        ) : (
          <span className="ad-btn ad-btn-ghost opacity-50">Previous</span>
        )}
        <span className="text-muted text-[0.85rem]">
          Page {page} of {pageCount}
        </span>
        {page < pageCount ? (
          <Link href={hrefFor(page + 1)} rel="next" className="ad-btn ad-btn-ghost">
            Next
          </Link>
        ) : (
          <span className="ad-btn ad-btn-ghost opacity-50">Next</span>
        )}
      </div>
    </nav>
  );
}
