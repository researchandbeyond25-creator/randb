import { requirePermission } from '@/lib/access/guard';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import DeleteButton from '@/components/admin/DeleteButton';
import DestinationPicker from '@/components/admin/kit/DestinationPicker';
import { PageHeader } from '@/components/admin/kit/surfaces';
import {
  BilingualField,
  Field,
  fieldProps,
  FormActions,
  FormGrid,
  FormSection,
  LangNote,
  Toggle,
} from '@/components/admin/kit/form';
import { deleteCtaDefinition, saveCtaDefinition } from '@/app/admin/cms-actions';
import { CTA_INTENTS, getCta } from '@/lib/cms/cta';
import { decodeDestination } from '@/lib/content/destinations';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function CtaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const { id: rawId } = await params;
  const flash = await searchParams;
  const isNew = rawId === 'new';
  const id = isNew ? 0 : Number(rawId);
  const row = isNew ? null : await getCta(id);
  if (!isNew && !row) notFound();

  const services = await query<{ id: number; title: string }>(
    'SELECT id, title FROM services WHERE is_active ORDER BY sort_order, id',
  );
  const destination = decodeDestination(row ? JSON.stringify(row.destination) : '');

  return (
    <>
      <PageHeader
        title={isNew ? 'Add a button' : row?.label_en || row?.label_bn || 'Button'}
        description="What it says, what it is for, and where it goes."
      />
      <Flash saved={flash.saved} error={flash.error} />

      <form action={saveCtaDefinition} className="space-y-5">
        {isNew ? null : <input type="hidden" name="id" value={id} />}

        <FormSection title="Label" description="Leave one language empty to use the other on both pages.">
          <LangNote />
          <BilingualField
            label="Button text"
            baseName="label"
            required
            render={(name) => (
              <input
                {...fieldProps(name)}
                className="ad-input"
                maxLength={80}
                defaultValue={name.endsWith('_bn') ? (row?.label_bn ?? '') : (row?.label_en ?? '')}
              />
            )}
          />
        </FormSection>

        <FormSection title="Destination">
          <DestinationPicker name="destination" value={destination} services={services} />
        </FormSection>

        <FormSection
          title="Purpose and appearance"
          description="The purpose is recorded so a later batch can report on which asks convert; it does not change where the button goes."
        >
          <FormGrid cols={2}>
            <Field label="What it is for" name="intent" required>
              <select {...fieldProps('intent', { required: true })} className="ad-input" defaultValue={row?.intent ?? 'consultation'}>
                {CTA_INTENTS.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label} — {i.hint}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Appearance" name="variant">
              <select {...fieldProps('variant')} className="ad-input" defaultValue={row?.variant ?? 'primary'}>
                <option value="primary">Solid</option>
                <option value="secondary">Outlined</option>
                <option value="ghost">Plain</option>
                <option value="link">Text link</option>
              </select>
            </Field>
          </FormGrid>
          <FormGrid cols={2}>
            <Field
              label="Key"
              name="key"
              required
              hint="A short name you will recognise in the list, such as book-consultation. Letters, numbers and hyphens."
            >
              <input
                {...fieldProps('key', { hint: true, required: true })}
                className="ad-input"
                maxLength={50}
                defaultValue={row?.key ?? ''}
              />
            </Field>
            <Field label="Display order" name="sort_order" hint="Lower numbers come first in the list.">
              <input
                {...fieldProps('sort_order', { hint: true })}
                type="number"
                className="ad-input"
                defaultValue={String(row?.sort_order ?? 0)}
              />
            </Field>
          </FormGrid>
          <Toggle
            name="is_active"
            label="Use this button on the website"
            hint="Turn it off and it disappears from every record that uses it, rather than becoming a dead link."
            defaultChecked={row?.is_active ?? true}
          />
        </FormSection>

        <FormActions submitLabel={isNew ? 'Add button' : 'Save changes'} cancelHref="/admin/ctas" />
      </form>

      {isNew ? null : (
        <form action={deleteCtaDefinition} className="mt-6">
          <input type="hidden" name="id" value={id} />
          <DeleteButton
            label="Delete this button"
            title="Delete this button?"
            confirmText="Records using it simply lose their button; nothing else breaks. This cannot be undone."
          />
        </form>
      )}
    </>
  );
}
