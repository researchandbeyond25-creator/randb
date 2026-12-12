'use client';

import Link from 'next/link';
import DataTable, { type Column } from '../kit/DataTable';
import RowActions from '../kit/RowActions';
import { VisibilityPill } from '../kit/status';
import { EmptyState } from '../kit/feedback';
import { IconEdit, IconExternal } from '../icons';

export type TestimonialRow = {
  id: number;
  name: string;
  role: string;
  excerpt: string;
  rating: number;
  sort_order: number;
  is_active: boolean;
  languages: string;
};

export default function TestimonialsTable({ rows }: { rows: TestimonialRow[] }) {
  const columns: Column<TestimonialRow>[] = [
    {
      id: 'name',
      header: 'Client',
      primary: true,
      sortValue: (r) => r.name.toLowerCase(),
      searchValue: (r) => `${r.name} ${r.role} ${r.excerpt}`,
      cell: (r) => (
        <Link href={`/admin/testimonials/${r.id}`} className="text-heading font-semibold hover:underline">
          {r.name}
        </Link>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      optional: true,
      sortValue: (r) => r.role.toLowerCase(),
      cell: (r) => <span className="text-muted">{r.role || '—'}</span>,
    },
    {
      id: 'excerpt',
      header: 'Review',
      cell: (r) => <span className="text-muted line-clamp-2 max-w-md">{r.excerpt || '—'}</span>,
    },
    {
      id: 'rating',
      header: 'Rating',
      width: '6.5rem',
      sortValue: (r) => r.rating,
      cell: (r) => (
        <span className="tabular-nums">
          {r.rating}
          <span className="text-subtle">/5</span>
        </span>
      ),
    },
    {
      id: 'order',
      header: 'Order',
      width: '5.5rem',
      optional: true,
      hiddenByDefault: true,
      sortValue: (r) => r.sort_order,
      cell: (r) => <span className="text-muted tabular-nums">{r.sort_order}</span>,
    },
    {
      id: 'languages',
      header: 'Languages',
      optional: true,
      sortValue: (r) => r.languages,
      cell: (r) => <span className="text-muted">{r.languages}</span>,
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
      tableId="testimonials"
      caption="Client reviews shown on the website"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      searchPlaceholder="Search reviews"
      empty={
        <EmptyState
          title="No testimonials yet"
          hint="The reviews section stays hidden on the website until you add one."
          href="/admin/testimonials/new"
          cta="Add testimonial"
        />
      }
      rowActions={(r) => (
        <RowActions
          label={`Actions for the review by ${r.name}`}
          actions={[
            { kind: 'link', label: 'Edit', href: `/admin/testimonials/${r.id}`, icon: <IconEdit size={14} /> },
            { kind: 'link', label: 'View on website', href: '/#testimonials', icon: <IconExternal size={14} /> },
          ]}
        />
      )}
    />
  );
}
