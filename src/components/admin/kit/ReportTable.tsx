import Link from 'next/link';
import { EmptyState } from './feedback';

/**
 * GP-07 — a plain server-rendered table for report screens.
 *
 * The GP-03 `DataTable` is a client component with search, sorting and column menus. It is
 * the right thing for a working list and the wrong thing for a report, which is read, not
 * manipulated, and which should not ship a kilobyte of JavaScript to render twenty rows.
 *
 * This is the markup the GP-06 marketing screens already hand-rolled, extracted once so
 * the GP-07 reports do not hand-roll it again. Styling, spacing and the header treatment
 * are unchanged from those screens — this introduces no new visual language.
 */

export type ReportColumn<T> = {
  key: string;
  header: string;
  align?: 'left' | 'right';
  /** Marks a cell as holding customer data, which the evidence mask redacts. */
  customer?: boolean;
  cell: (row: T) => React.ReactNode;
};

export function ReportTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  footer,
}: {
  caption: string;
  columns: ReportColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  empty: { title: string; hint?: string };
  footer?: React.ReactNode;
}) {
  if (rows.length === 0) {
    return <EmptyState title={empty.title} hint={empty.hint} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[0.88rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-subtle text-left" style={{ background: 'var(--rb-ad-head)' }}>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`px-5 py-2.5 font-semibold ${column.align === 'right' ? 'text-right' : ''}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t" style={{ borderColor: 'var(--rb-ad-line)' }}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  data-customer={column.customer ? 'true' : undefined}
                  className={`px-5 py-2.5 ${column.align === 'right' ? 'text-right' : ''}`}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </div>
  );
}

/** A figure that is a share of something, or an explicit dash when there is no denominator. */
export function Share({ value }: { value: number | null }) {
  if (value === null) return <span className="text-subtle">—</span>;
  return <>{value}%</>;
}

/** A drill-down into an operational workspace, carrying the report's own filters. */
export function DrillLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-signal font-medium underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}
