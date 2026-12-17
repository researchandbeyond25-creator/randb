import { requirePermission } from '@/lib/access/guard';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import DeleteButton from '@/components/admin/DeleteButton';
import DestinationPicker from '@/components/admin/kit/DestinationPicker';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { InlineMessage } from '@/components/admin/kit/feedback';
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
import { deleteNavigationItem, saveNavigationItem } from '@/app/admin/cms-actions';
import { getNavItem, listNav, NAV_LOCATIONS } from '@/lib/cms/nav';
import { decodeDestination } from '@/lib/content/destinations';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GP-04 — one navigation link.
 *
 * The destination goes through the existing DestinationPicker, so a navigation link can
 * only point where a call to action can point: a homepage section, an existing page, a
 * service, WhatsApp, or a validated external address. There is no free-text href field,
 * which is what keeps `javascript:` and friends out of the site's own menu.
 */
export default async function NavigationItemPage({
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

  const row = isNew ? null : await getNavItem(id);
  if (!isNew && !row) notFound();

  const [siblings, services] = await Promise.all([
    listNav(),
    query<{ id: number; title: string }>('SELECT id, title FROM services WHERE is_active ORDER BY sort_order, id'),
  ]);

  const parents = siblings.filter((s) => s.location === 'header' && s.parent_id === null && s.id !== id);
  const destination = decodeDestination(row ? JSON.stringify(row.destination) : '');

  return (
    <>
      <PageHeader
        title={isNew ? 'Add a navigation link' : row?.label_en || row?.label_bn || 'Navigation link'}
        description="Where it sits, what it says, and where it goes."
      />
      <Flash saved={flash.saved} error={flash.error} />

      <form action={saveNavigationItem} className="space-y-5">
        {isNew ? null : <input type="hidden" name="id" value={id} />}

        <FormSection title="Text" description="Leave one language empty to use the other on both pages.">
          <LangNote />
          <BilingualField
            label="Link text"
            baseName="label"
            required
            render={(name) => (
              <input
                {...fieldProps(name)}
                className="ad-input"
                maxLength={60}
                defaultValue={name.endsWith('_bn') ? (row?.label_bn ?? '') : (row?.label_en ?? '')}
              />
            )}
          />
        </FormSection>

        <FormSection title="Destination">
          <DestinationPicker name="destination" value={destination} services={services} />
        </FormSection>

        <FormSection title="Placement">
          <FormGrid cols={3}>
            <Field label="Menu" name="location">
              <select {...fieldProps('location')} className="ad-input" defaultValue={row?.location ?? 'header'}>
                {NAV_LOCATIONS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Inside"
              name="parent_id"
              hint="Header only, one level deep."
            >
              <select
                {...fieldProps('parent_id', { hint: true })}
                className="ad-input"
                defaultValue={row?.parent_id ? String(row.parent_id) : ''}
              >
                <option value="">Top level</option>
                {parents.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.label_en || p.label_bn || `Link ${p.id}`}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Display order" name="sort_order" hint="Lower numbers come first.">
              <input
                {...fieldProps('sort_order', { hint: true })}
                type="number"
                className="ad-input"
                defaultValue={String(row?.sort_order ?? 0)}
              />
            </Field>
          </FormGrid>
          <Toggle name="is_visible" label="Show this link" defaultChecked={row?.is_visible ?? true} />
          <Toggle
            name="publish"
            label="Publish it to the website"
            hint="Leave this off to keep working on it. A draft link is never shown to visitors."
            defaultChecked={row?.status === 'published'}
          />
        </FormSection>

        <InlineMessage tone="info">
          A link whose destination no longer resolves is left out of the menu rather than rendered as a dead
          link.
        </InlineMessage>

        <FormActions submitLabel="Save" cancelHref="/admin/pages/navigation" />
      </form>

      {/* Its own form: a delete button inside the save form would submit the save. */}
      {isNew ? null : (
        <form action={deleteNavigationItem} className="mt-6">
          <input type="hidden" name="id" value={id} />
          <DeleteButton
            label="Delete this link"
            title="Delete this link?"
            confirmText="Any submenu beneath it is deleted too. This cannot be undone."
          />
        </form>
      )}
    </>
  );
}
