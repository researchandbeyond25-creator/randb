import { query, queryOne } from '../db';
import { normaliseSlug, readFields } from './records';
import type { Field, FieldGroup } from './schema';

/**
 * GP-04 — the services extension.
 *
 * Services already existed and were already live. The brief says extend them, not
 * rebuild them, so none of this touches the existing form, its validation, its server
 * action or the inquiry relationship: `title`, `summary_*`, `features_*`,
 * `starting_price`, `icon`, `sort_order` and `is_active` keep exactly the behaviour
 * they had, including `is_active` remaining the switch that shows a service on the
 * website and offers it in the request form.
 *
 * What this adds is the detail page's own content, in a second form on the same screen,
 * writing only the columns GP-04 introduced.
 *
 * Publication: a service does not get its own draft/publish pair, because that would
 * mean two different switches deciding whether the same service is visible. Instead the
 * published snapshot — which the detail route reads — is refreshed whenever an active
 * service is saved, and cleared when it is deactivated.
 */

export const SERVICE_EXTRA_GROUPS: FieldGroup[] = [
  {
    title: 'Detail page',
    description:
      'The service’s own page. Leave it empty and the service still appears on the homepage; only its detail page needs this.',
    fields: [
      { type: 'slug', name: 'slug', label: 'Web address', from: 'title', required: true },
      { type: 'text', name: 'title', label: 'Heading on the detail page', bilingual: true, max: 150, hint: 'Leave empty to use the service name.' },
      { type: 'textarea', name: 'detail', label: 'Full description', bilingual: true, rows: 6 },
      { type: 'list', name: 'deliverables', label: 'What the client receives', bilingual: true },
      { type: 'media', name: 'cover_media_id', label: 'Cover image', accept: 'image' },
      { type: 'cta', name: 'primary_cta_id', label: 'Button on the detail page' },
      { type: 'relation', name: 'related_service_ids', label: 'Related services', target: 'services' },
      { type: 'bool', name: 'is_featured', label: 'Feature this service', hint: 'Promotes it into the section’s lead panel.' },
    ],
  },
  {
    title: 'Search and sharing',
    description: 'How the detail page appears in search results. Leave a field empty to fall back to the page default.',
    fields: [
      { type: 'text', name: 'seo_title', label: 'Search title', bilingual: true, max: 70 },
      { type: 'textarea', name: 'seo_description', label: 'Search description', bilingual: true, rows: 2, max: 170 },
      { type: 'text', name: 'seo_canonical', label: 'Canonical URL' },
      { type: 'media', name: 'seo_og_media_id', label: 'Social sharing image', accept: 'image' },
      {
        type: 'bool',
        name: 'seo_noindex',
        label: 'Keep out of search engines',
        hint: 'The page stays on the website and keeps working.',
      },
    ],
  },
];

export function serviceExtraFields(): Field[] {
  return SERVICE_EXTRA_GROUPS.flatMap((g) => g.fields);
}

export type SaveServiceExtraResult = { ok: true } | { ok: false; errors: Record<string, string> };

export async function saveServiceExtras(id: number, fd: FormData): Promise<SaveServiceExtraResult> {
  const existing = await queryOne<{ title: string; is_active: boolean }>(
    'SELECT title, is_active FROM services WHERE id = $1',
    [id],
  );
  if (!existing) return { ok: false, errors: { _form: 'That service no longer exists.' } };

  const { columns, errors } = readFields(serviceExtraFields(), fd);

  // The slug is required for a detail route; derive one from the service name rather
  // than refusing the save, so an owner who only wanted to add a description is not
  // blocked by a field they did not know about.
  const slugColumn = columns.find((c) => c.name === 'slug');
  if (slugColumn && !String(slugColumn.value)) {
    slugColumn.value = normaliseSlug(existing.title) || `service-${id}`;
    delete errors.slug;
  }

  if (slugColumn) {
    const clash = await queryOne<{ id: number }>('SELECT id FROM services WHERE slug = $1 AND id <> $2', [
      slugColumn.value,
      id,
    ]);
    if (clash) errors.slug = 'Another service already uses that web address.';
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const assignments = columns.map((c, i) => `${c.name} = $${i + 2}`).join(', ');
  await query(`UPDATE services SET ${assignments}, updated_at = now() WHERE id = $1`, [
    id,
    ...columns.map((c) => c.value),
  ]);

  await refreshServiceSnapshot(id);
  return { ok: true };
}

/**
 * Keeps a service's published snapshot in step with `is_active`.
 *
 * Called after any save. An active service's snapshot is rewritten from its current
 * columns; an inactive service's snapshot is cleared, which removes its detail page and
 * its sitemap entry in the same step that takes it off the homepage.
 */
export async function refreshServiceSnapshot(id: number): Promise<void> {
  await query(
    `UPDATE services AS t
        SET published_at = CASE WHEN t.is_active THEN now() ELSE NULL END,
            published_snapshot = CASE WHEN t.is_active THEN to_jsonb(t) - 'published_snapshot' ELSE NULL END
      WHERE t.id = $1`,
    [id],
  );
}
