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
import { PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { RenderGroups } from '@/components/admin/cms/Fields';
import Flash from '@/components/admin/Flash';
import { buildFieldContext } from '@/lib/cms/form-context';
import { SERVICE_EXTRA_GROUPS, serviceExtraFields } from '@/lib/cms/services-extra';
import { saveServiceDetail } from '@/app/admin/cms-actions';
import { queryOne } from '@/lib/db';
import { SERVICE_ICONS } from '@/lib/options';
import type { Service } from '@/lib/types';
import { deleteService, saveService } from '../../../actions';

export const dynamic = 'force-dynamic';

export default async function ServiceEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requirePermission('content.view');
  const { id } = await params;
  const { error, saved } = await searchParams;
  const isNew = id === 'new';
  const service = isNew
    ? null
    : await queryOne<Record<string, unknown> & Service>('SELECT * FROM services WHERE id = $1', [Number(id) || 0]);
  if (!isNew && !service) notFound();

  // GP-04 added the detail page's own fields. They are a second form so the existing
  // service form — and the validation and request-form relationship behind it — is
  // untouched.
  const extraCtx = service ? await buildFieldContext(serviceExtraFields(), service) : null;

  return (
    <>
      <p className="mb-3 text-[0.86rem]">
        <Link href="/admin/services" className="text-muted hover:underline">
          ← All services
        </Link>
      </p>
      <PageHeader title={isNew ? 'Add service' : 'Edit service'} />
      <Flash saved={saved} />
      {error ? (
        <InlineMessage tone="danger" className="mb-5">
          {error}
        </InlineMessage>
      ) : null}

      <form action={saveService} className="max-w-4xl space-y-5">
        {service ? <input type="hidden" name="id" value={service.id} /> : null}

        <FormSection title="Name and icon" description="How the service is identified across the website.">
          <Field
            label="Service name"
            name="title"
            required
            hint="Shown as written on both the Bangla and the English page."
          >
            <input
              id="title"
              name="title"
              required
              maxLength={150}
              defaultValue={service?.title ?? ''}
              className="ad-input"
              aria-describedby="title-hint"
            />
          </Field>
          <Field label="Icon" name="icon">
            <select
              id="icon"
              name="icon"
              defaultValue={service?.icon ?? 'general'}
              className="ad-input sm:max-w-xs"
            >
              {SERVICE_ICONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </FormSection>

        <FormSection title="Description" description="The service card text and its bullet points.">
          <LangNote />
          <BilingualField
            label="Short description"
            baseName="summary"
            render={(name, lang) => (
              <textarea
                id={name}
                name={name}
                lang={lang}
                rows={3}
                maxLength={500}
                defaultValue={(lang === 'bn' ? service?.summary_bn : service?.summary_en) ?? ''}
                className="ad-input resize-y"
              />
            )}
          />
          <BilingualField
            label="Bullet points"
            baseName="features"
            hint="One point per line, up to 10."
            render={(name, lang) => (
              <textarea
                id={name}
                name={name}
                lang={lang}
                rows={5}
                defaultValue={((lang === 'bn' ? service?.features_bn : service?.features_en) ?? []).join('\n')}
                className="ad-input resize-y"
              />
            )}
          />
        </FormSection>

        <FormSection title="Price and placement">
          <FormGrid>
            <Field
              label="Starting price (BDT)"
              name="starting_price"
              optionalNote
              hint='Numbers only, for example 5000. Leave empty to show "priced per project".'
            >
              <input
                id="starting_price"
                name="starting_price"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={9}
                defaultValue={service?.starting_price ?? ''}
                className="ad-input"
                aria-describedby="starting_price-hint"
              />
            </Field>
            <Field label="Sort order" name="sort_order" hint="Smaller numbers appear first.">
              <input
                id="sort_order"
                name="sort_order"
                type="number"
                min={0}
                max={9999}
                defaultValue={service?.sort_order ?? 0}
                className="ad-input"
                aria-describedby="sort_order-hint"
              />
            </Field>
          </FormGrid>
          <Toggle
            name="is_active"
            label="Show on the website"
            hint="Also controls whether it appears as a choice in the request form."
            defaultChecked={service?.is_active ?? true}
          />
        </FormSection>

        <FormActions submitLabel={isNew ? 'Add service' : 'Save changes'} cancelHref="/admin/services" />
      </form>

      {service && extraCtx ? (
        <form action={saveServiceDetail} className="mt-8 max-w-4xl space-y-5">
          <input type="hidden" name="id" value={service.id} />
          <Panel padded>
            <h2 className="text-heading text-[0.95rem] font-semibold">The service’s own page</h2>
            <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
              Everything above is what the homepage card shows. What follows is the service’s detail page, which
              is optional — a service without it still appears on the homepage. “Show on the website” above
              controls both.
            </p>
          </Panel>
          <RenderGroups groups={SERVICE_EXTRA_GROUPS} row={service} ctx={extraCtx} />
          <FormActions submitLabel="Save the detail page" cancelHref="/admin/services" />
        </form>
      ) : null}

      {isNew ? (
        <InlineMessage tone="info" className="mt-6">
          Add the service first. Its detail page, cover image and search settings can be filled in once it
          exists.
        </InlineMessage>
      ) : null}

      {service ? (
        <form action={deleteService} className="mt-6">
          <input type="hidden" name="id" value={service.id} />
          <DeleteButton
            label="Delete service"
            title={`Delete "${service.title}"?`}
            confirmText='Past requests keep the service name, so your records stay intact. To only take it off the website, untick "Show on the website" instead.'
            confirmWord="delete"
          />
        </form>
      ) : null}
    </>
  );
}
