import { requirePermission } from '@/lib/access/guard';
import Flash from '@/components/admin/Flash';
import TestimonialsTable, { type TestimonialRow } from '@/components/admin/tables/TestimonialsTable';
import { LinkButton, PageHeader } from '@/components/admin/kit/surfaces';
import { query } from '@/lib/db';
import type { Testimonial } from '@/lib/types';

function languages(t: Testimonial): string {
  const bn = Boolean(t.content_bn.trim());
  const en = Boolean(t.content_en.trim());
  if (bn && en) return 'Bangla + English';
  if (bn) return 'Bangla only';
  if (en) return 'English only';
  return 'No review text';
}

export default async function TestimonialsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;
  const testimonials = await query<Testimonial>('SELECT * FROM testimonials ORDER BY sort_order, id');

  const rows: TestimonialRow[] = testimonials.map((t) => ({
    id: t.id,
    name: t.name,
    role: t.role_bn || t.role_en,
    excerpt: t.content_bn || t.content_en,
    rating: t.rating,
    sort_order: t.sort_order,
    is_active: t.is_active,
    languages: languages(t),
  }));

  const visible = rows.filter((r) => r.is_active).length;

  return (
    <>
      <PageHeader
        title="Testimonials"
        description="Client reviews shown on the website. Only add reviews real clients gave you."
        meta={
          <span className="text-muted text-[0.86rem]">
            {rows.length} review{rows.length === 1 ? '' : 's'} · {visible} shown on the website
          </span>
        }
        actions={
          <LinkButton href="/admin/testimonials/new" variant="primary">
            Add testimonial
          </LinkButton>
        }
      />
      <Flash {...flash} />
      <TestimonialsTable rows={rows} />
    </>
  );
}
