import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DeleteButton from '@/components/admin/DeleteButton';
import { BilingualField, Field, FormActions, FormGrid, FormSection, LangNote, Toggle } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { queryOne } from '@/lib/db';
import type { Faq } from '@/lib/types';
import { deleteFaq, saveFaq } from '../../../actions';

export default async function FaqEditPage({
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
  const item = isNew ? null : await queryOne<Faq>('SELECT * FROM faqs WHERE id = $1', [Number(id) || 0]);
  if (!isNew && !item) notFound();

  return (
    <>
      <p className="mb-3 text-[0.86rem]">
        <Link href="/admin/faqs" className="text-muted hover:underline">
          ← All questions
        </Link>
      </p>
      <PageHeader title={isNew ? 'Add question' : 'Edit question'} />
      {error ? (
        <InlineMessage tone="danger" className="mb-5">
          {error}
        </InlineMessage>
      ) : null}

      <form action={saveFaq} className="max-w-4xl space-y-5">
        {item ? <input type="hidden" name="id" value={item.id} /> : null}

        <FormSection title="Question and answer" description="Shown in the FAQ section above the request form.">
          <LangNote />
          <BilingualField
            label="Question"
            baseName="question"
            render={(name, lang) => (
              <input
                id={name}
                name={name}
                lang={lang}
                maxLength={300}
                defaultValue={(lang === 'bn' ? item?.question_bn : item?.question_en) ?? ''}
                className="ad-input"
              />
            )}
          />
          <BilingualField
            label="Answer"
            baseName="answer"
            render={(name, lang) => (
              <textarea
                id={name}
                name={name}
                lang={lang}
                rows={7}
                maxLength={2000}
                defaultValue={(lang === 'bn' ? item?.answer_bn : item?.answer_en) ?? ''}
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

        <FormActions submitLabel={isNew ? 'Add question' : 'Save changes'} cancelHref="/admin/faqs" />
      </form>

      {item ? (
        <form action={deleteFaq} className="mt-6">
          <input type="hidden" name="id" value={item.id} />
          <DeleteButton
            label="Delete question"
            title="Delete this question?"
            confirmText="It will be removed from the website immediately. This cannot be undone."
          />
        </form>
      ) : null}
    </>
  );
}
