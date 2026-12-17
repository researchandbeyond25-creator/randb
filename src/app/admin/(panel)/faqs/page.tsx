import { requirePermission } from '@/lib/access/guard';
import Flash from '@/components/admin/Flash';
import FaqsTable, { type FaqRow } from '@/components/admin/tables/FaqsTable';
import { LinkButton, PageHeader } from '@/components/admin/kit/surfaces';
import { query } from '@/lib/db';
import type { Faq } from '@/lib/types';

function languages(faq: Faq): string {
  const bn = Boolean(faq.question_bn.trim());
  const en = Boolean(faq.question_en.trim());
  if (bn && en) return 'Bangla + English';
  if (bn) return 'Bangla only';
  if (en) return 'English only';
  return 'No question text';
}

export default async function FaqsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;
  const faqs = await query<Faq>('SELECT * FROM faqs ORDER BY sort_order, id');

  const rows: FaqRow[] = faqs.map((faq) => ({
    id: faq.id,
    question: faq.question_bn || faq.question_en,
    answer: faq.answer_bn || faq.answer_en,
    sort_order: faq.sort_order,
    is_active: faq.is_active,
    languages: languages(faq),
  }));

  const visible = rows.filter((r) => r.is_active).length;

  return (
    <>
      <PageHeader
        title="FAQs"
        description="Questions and answers shown above the request form."
        meta={
          <span className="text-muted text-[0.86rem]">
            {rows.length} question{rows.length === 1 ? '' : 's'} · {visible} shown on the website
          </span>
        }
        actions={
          <LinkButton href="/admin/faqs/new" variant="primary">
            Add question
          </LinkButton>
        }
      />
      <Flash {...flash} />
      <FaqsTable rows={rows} />
    </>
  );
}
