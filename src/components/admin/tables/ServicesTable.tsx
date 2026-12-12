'use client';

import Link from 'next/link';
import DataTable, { type Column } from '../kit/DataTable';
import RowActions from '../kit/RowActions';
import { VisibilityPill } from '../kit/status';
import { EmptyState } from '../kit/feedback';
import { IconEdit, IconExternal } from '../icons';

export type ServiceRow = {
  id: number;
  title: string;
  sort_order: number;
  is_active: boolean;
  price_label: string;
  languages: string;
  features: number;
};

/**
 * The services list. Columns are defined here rather than on the page because a cell
 * renderer is a function, and functions cannot cross the server/client boundary — the
 * page sends plain rows and this component gives them a shape.
 */
export default function ServicesTable({ rows }: { rows: ServiceRow[] }) {
  const columns: Column<ServiceRow>[] = [
    {
      id: 'title',
      header: 'Service',
      primary: true,
      sortValue: (r) => r.title.toLowerCase(),
      searchValue: (r) => r.title,
      cell: (r) => (
        <Link href={`/admin/services/${r.id}`} className="text-heading font-semibold hover:underline">
          {r.title}
        </Link>
      ),
    },
    {
      id: 'order',
      header: 'Order',
      width: '5.5rem',
      sortValue: (r) => r.sort_order,
      cell: (r) => <span className="text-muted tabular-nums">{r.sort_order}</span>,
    },
    {
      id: 'price',
      header: 'Price',
      sortValue: (r) => r.price_label,
      searchValue: (r) => r.price_label,
      cell: (r) => r.price_label,
    },
    {
      id: 'languages',
      header: 'Languages',
      sortValue: (r) => r.languages,
      cell: (r) => <span className="text-muted">{r.languages}</span>,
    },
    {
      id: 'features',
      header: 'Features',
      optional: true,
      hiddenByDefault: true,
      align: 'right',
      sortValue: (r) => r.features,
      cell: (r) => <span className="tabular-nums">{r.features}</span>,
    },
    {
      id: 'visible',
      header: 'On website',
      width: '8rem',
      sortValue: (r) => (r.is_active ? 1 : 0),
      cell: (r) => <VisibilityPill active={r.is_active} />,
    },
  ];

  return (
    <DataTable
      tableId="services"
      caption="Services shown on the website"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      searchPlaceholder="Search services"
      pageSize={25}
      empty={
        <EmptyState
          title="No services yet"
          hint="Add your first service to show it on the website and in the request form."
          href="/admin/services/new"
          cta="Add service"
        />
      }
      rowActions={(r) => (
        <RowActions
          label={`Actions for ${r.title}`}
          actions={[
            { kind: 'link', label: 'Edit', href: `/admin/services/${r.id}`, icon: <IconEdit size={14} /> },
            { kind: 'link', label: 'View on website', href: '/#services', icon: <IconExternal size={14} /> },
          ]}
        />
      )}
    />
  );
}
