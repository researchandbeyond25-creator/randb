import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DeleteButton from '@/components/admin/DeleteButton';
import { InlineMessage } from '@/components/admin/kit/feedback';
import {
  BilingualField,
  Field,
  FormActions,
  FormGrid,
  FormSection,
  LangNote,
  Toggle,
} from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { queryOne } from '@/lib/db';
import type { Testimonial } from '@/lib/types';
import { deleteTestimonial, saveTestimonial } from '../../../actions';

export default async function TestimonialEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePermission('content.view');
  const { id } = await params;
  const { error } = await searchParams;
  const isNew = id === 'new';
  const item = isNew
    ? null
    : await queryOne<Testimonial>('SELECT * FROM testimonials WHERE id = $1', [Number(id) || 0]);
  if (!isNew && !item) notFound();

  return (
    <>
      <p className="mb-3 text-[0.86rem]">
        <Link href="/admin/testimonials" className="text-muted hover:underline">
          ← All testimonials
        </Link>
      </p>
      <PageHeader title={isNew ? 'Add testimonial' : 'Edit testimonial'} />
      {error ? (
        <InlineMessage tone="danger" className="mb-5">
          {error}
        </InlineMessage>
      ) : null}

      <form action={saveTestimonial} className="max-w-4xl space-y-5">
        {item ? <input type="hidden" name="id" value={item.id} /> : null}

        <FormSection
          title="Who gave this review"
          description="Only add reviews a real client actually gave you."
        >
          <FormGrid>
            <Field label="Client name" name="name" required>
              <input
                id="name"
                name="name"
                required
                maxLength={120}
                defaultValue={item?.name ?? ''}
                className="ad-input"
              />
            </Field>
            <Field label="Rating" name="rating">
              <select id="rating" name="rating" defaultValue={String(item?.rating ?? 5)} className="ad-input">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} star{n === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            </Field>
          </FormGrid>
        </FormSection>

        <FormSection title="The review" description="Shown in the reviews section of the website.">
          <LangNote />
          <BilingualField
            label="University or designation"
            baseName="role"
            hint="Example: পিএইচডি গবেষক, ঢাকা বিশ্ববিদ্যালয় / PhD researcher, University of Dhaka"
            render={(name, lang) => (
              <input
                id={name}
                name={name}
                lang={lang}
                maxLength={160}
                defaultValue={(lang === 'bn' ? item?.role_bn : item?.role_en) ?? ''}
                className="ad-input"
              />
            )}
          />
          <BilingualField
            label="Review"
            baseName="content"
            render={(name, lang) => (
              <textarea
                id={name}
                name={name}
                lang={lang}
                rows={6}
                maxLength={1200}
                defaultValue={(lang === 'bn' ? item?.content_bn : item?.content_en) ?? ''}
                className="ad-input resize-y"
              />
            )}
          />
        </FormSection>

        <FormSection title="Placement" description="Where this appears and whether the website shows it.">
          <FormGrid>
            <Field label="Sort order" name="sort_order" hint="Smaller numbers appear first.">
              <input
                id="sort_order"
                name="sort_order"
                type="number"
                min={0}
                max={9999}
                defaultValue={item?.sort_order ?? 0}
                className="ad-input"
                aria-describedby="sort_order-hint"
              />
            </Field>
            <div className="flex items-end pb-2">
              <Toggle name="is_active" label="Show on the website" defaultChecked={item?.is_active ?? true} />
            </div>
          </FormGrid>
        </FormSection>

        <FormActions
          submitLabel={isNew ? 'Add testimonial' : 'Save changes'}
          cancelHref="/admin/testimonials"
        />
      </form>

      {item ? (
        <form action={deleteTestimonial} className="mt-6">
          <input type="hidden" name="id" value={item.id} />
          <DeleteButton
            label="Delete testimonial"
            title="Delete this review?"
            confirmText={`The review from ${item.name} will be removed from the website. This cannot be undone.`}
          />
        </form>
      ) : null}
    </>
  );
}
