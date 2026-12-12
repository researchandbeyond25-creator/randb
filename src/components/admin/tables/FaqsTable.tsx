'use client';

import Link from 'next/link';
import DataTable, { type Column } from '../kit/DataTable';
import RowActions from '../kit/RowActions';
import { VisibilityPill } from '../kit/status';
import { EmptyState } from '../kit/feedback';
import { IconEdit, IconExternal } from '../icons';

export type FaqRow = {
  id: number;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  languages: string;
};

export default function FaqsTable({ rows }: { rows: FaqRow[] }) {
  const columns: Column<FaqRow>[] = [
    {
      id: 'question',
      header: 'Question',
      primary: true,
      sortValue: (r) => r.question.toLowerCase(),
      searchValue: (r) => `${r.question} ${r.answer}`,
      cell: (r) => (
        <Link href={`/admin/faqs/${r.id}`} className="text-heading font-semibold hover:underline">
          {r.question}
        </Link>
      ),
    },
    {
      id: 'answer',
      header: 'Answer',
      cell: (r) => <span className="text-muted line-clamp-2 max-w-lg">{r.answer || '—'}</span>,
    },
    {
      id: 'order',
      header: 'Order',
      width: '5.5rem',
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
      tableId="faqs"
      caption="Questions shown above the request form"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      searchPlaceholder="Search questions"
      empty={
        <EmptyState
          title="No questions yet"
          hint="The FAQ section stays hidden on the website until you add one."
          href="/admin/faqs/new"
          cta="Add question"
        />
      }
      rowActions={(r) => (
        <RowActions
          label={`Actions for this question`}
          actions={[
            { kind: 'link', label: 'Edit', href: `/admin/faqs/${r.id}`, icon: <IconEdit size={14} /> },
            { kind: 'link', label: 'View on website', href: '/#faq', icon: <IconExternal size={14} /> },
          ]}
        />
      )}
    />
  );
}
