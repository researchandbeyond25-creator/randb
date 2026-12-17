import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import DeleteButton from '@/components/admin/DeleteButton';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, fieldProps, FormActions, FormGrid, FormSection, LangNote } from '@/components/admin/kit/form';
import { removeMedia, replaceMedia, updateMediaDetails } from '@/app/admin/cms-actions';
import {
  ACCEPTED_EXTENSIONS,
  getMedia,
  isMediaPublic,
  mediaUsage,
  mediaUrl,
  MEDIA_FOLDERS,
} from '@/lib/cms/media';
import { formatBytes, formatDateTime } from '@/lib/format';

/**
 * GP-04 — one media asset.
 *
 * The three things that matter on this screen:
 *
 *  - Alternative text is edited here and only here, so every page using the asset gets
 *    the same description.
 *  - "Used by" is read from the `media_usage` view, which is a union of every live
 *    reference. Delete is refused while that list is non-empty, so deleting an asset
 *    can never leave a record pointing at nothing.
 *  - Whether a visitor can fetch the file at all is derived from publication, not
 *    stored. An asset only becomes publicly fetchable once a *published* record uses
 *    it, so a draft's image cannot be read by anyone who guesses its URL.
 */

export const dynamic = 'force-dynamic';

const ENTITY_LABELS: Record<string, string> = {
  products: 'Product',
  projects: 'Project',
  case_studies: 'Case study',
  industries: 'Industry',
  technology_groups: 'Technology group',
  team_members: 'Team member',
  why_us_points: 'Why us',
  capabilities: 'Capability',
  announcements: 'Announcement',
  services: 'Service',
  hero_content: 'Hero',
  final_cta: 'Closing call to action',
};

export default async function MediaDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('media.view');
  const { id: rawId } = await params;
  const flash = await searchParams;
  const id = Number(rawId);
  const media = await getMedia(id);
  if (!media) notFound();

  const [usage, isPublic] = await Promise.all([mediaUsage(id), isMediaPublic(id)]);
  const isImage = media.kind === 'image';

  return (
    <>
      <PageHeader
        title={media.title || media.original_name}
        description={`Added ${formatDateTime(media.created_at)}.`}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone="neutral">{media.kind}</Pill>
            {isPublic ? <Pill tone="success">Visible on the website</Pill> : <Pill tone="neutral">Not on the website</Pill>}
            {usage.length ? <Pill tone="info">Used by {usage.length}</Pill> : <Pill tone="warning">Unused</Pill>}
          </span>
        }
        actions={
          <Link href="/admin/media" className="ad-btn ad-btn-ghost">
            Back to the library
          </Link>
        }
      />
      <Flash saved={flash.saved} error={flash.error} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <form action={updateMediaDetails} className="space-y-5">
            <input type="hidden" name="id" value={media.id} />

            <FormSection
              title="Description"
              description="What a screen reader says in place of the image. One description per file, used everywhere."
            >
              <LangNote />
              <FormGrid cols={2}>
                <Field label="Description (Bangla)" name="alt_bn">
                  <input {...fieldProps('alt_bn')} className="ad-input" maxLength={220} defaultValue={media.alt_bn} />
                </Field>
                <Field label="Description (English)" name="alt_en">
                  <input {...fieldProps('alt_en')} className="ad-input" maxLength={220} defaultValue={media.alt_en} />
                </Field>
              </FormGrid>
              {isImage && !media.alt_bn.trim() && !media.alt_en.trim() ? (
                <InlineMessage tone="warning">
                  With no description this image is invisible to anyone using a screen reader. Leave it empty only
                  if the image is pure decoration.
                </InlineMessage>
              ) : null}
              <FormGrid cols={2}>
                <Field label="Caption (Bangla)" name="caption_bn" optionalNote hint="Shown under the image where a layout has room for it.">
                  <input {...fieldProps('caption_bn', { hint: true })} className="ad-input" maxLength={220} defaultValue={media.caption_bn} />
                </Field>
                <Field label="Caption (English)" name="caption_en" optionalNote>
                  <input {...fieldProps('caption_en')} className="ad-input" maxLength={220} defaultValue={media.caption_en} />
                </Field>
              </FormGrid>
            </FormSection>

            <FormSection title="Filing" description="Only affects how you find it in the library.">
              <FormGrid cols={2}>
                <Field label="Name" name="title">
                  <input {...fieldProps('title')} className="ad-input" maxLength={160} defaultValue={media.title} />
                </Field>
                <Field label="Folder" name="folder">
                  <select {...fieldProps('folder')} className="ad-input" defaultValue={media.folder}>
                    {MEDIA_FOLDERS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </Field>
              </FormGrid>
            </FormSection>

            <FormActions submitLabel="Save details" cancelHref="/admin/media" />
          </form>

          {media.storage_key ? (
            <Panel className="overflow-hidden">
              <PanelHeader
                title="Replace the file"
                description={`The replacement must be the same type (${media.kind}). An item that is live on the website cannot be swapped here: changing it would alter the public site without publishing. Upload the new file as its own item, point the record at it, then publish that record.`}
              />
              <form action={replaceMedia} encType="multipart/form-data" className="space-y-4 p-4">
                <input type="hidden" name="id" value={media.id} />
                <Field label="New file" name="file" hint={`Accepted: ${ACCEPTED_EXTENSIONS.join(', ')}.`}>
                  <input
                    {...fieldProps('file', { hint: true })}
                    type="file"
                    className="ad-input"
                    accept={ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(',')}
                  />
                </Field>
                <div className="flex justify-end">
                  <button type="submit" className="ad-btn ad-btn-ghost">
                    Replace file
                  </button>
                </div>
              </form>
            </Panel>
          ) : null}

          <Panel className="overflow-hidden">
            <PanelHeader
              title="Remove from the library"
              description={
                usage.length
                  ? 'Not available while something is using this item.'
                  : 'Nothing is using this item, so it can be removed.'
              }
            />
            <div className="p-4">
              {usage.length ? (
                <InlineMessage tone="warning">
                  {usage.length} record{usage.length === 1 ? '' : 's'} still use this item. Change those first.
                </InlineMessage>
              ) : (
                <form action={removeMedia}>
                  <input type="hidden" name="id" value={media.id} />
                  <DeleteButton
                    label="Remove"
                    title="Remove this item from the library?"
                    confirmText="The file is deleted from storage. This cannot be undone."
                    confirmWord="remove"
                  />
                </form>
              )}
            </div>
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel padded>
            <h2 className="text-heading mb-3 text-[0.95rem] font-semibold">Preview</h2>
            <div
              className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg"
              style={{ background: 'var(--rb-ad-head)', border: '1px solid var(--rb-ad-line)' }}
            >
              {isImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(media.id)} alt={media.alt_en || media.alt_bn || ''} className="h-full w-full object-contain" />
              ) : media.kind === 'video' ? (
                <a href={media.external_url ?? '#'} target="_blank" rel="noreferrer" className="text-[0.85rem] underline">
                  Open the video
                </a>
              ) : (
                <a href={mediaUrl(media.id)} target="_blank" rel="noreferrer" className="text-[0.85rem] underline">
                  Open the document
                </a>
              )}
            </div>
            <dl className="mt-4 space-y-1.5 text-[0.83rem]">
              <div className="flex justify-between gap-3">
                <dt className="text-subtle">File</dt>
                <dd className="text-ink min-w-0 truncate">{media.original_name}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-subtle">Type</dt>
                <dd className="text-ink">{media.mime_type}</dd>
              </div>
              {media.kind !== 'video' ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-subtle">Size</dt>
                  <dd className="text-ink tabular-nums">{formatBytes(Number(media.size_bytes))}</dd>
                </div>
              ) : null}
              {media.width && media.height ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-subtle">Dimensions</dt>
                  <dd className="text-ink tabular-nums">
                    {media.width}×{media.height}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <dt className="text-subtle">Last changed</dt>
                <dd className="text-ink">{formatDateTime(media.updated_at)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel padded>
            <h2 className="text-heading mb-2 text-[0.95rem] font-semibold">Used by</h2>
            {usage.length ? (
              <ul className="space-y-1.5 text-[0.85rem]">
                {usage.map((u) => (
                  <li key={`${u.entity}-${u.entity_id}-${u.field}`} className="text-muted">
                    {ENTITY_LABELS[u.entity] ?? u.entity} #{u.entity_id} — {u.field.replace(/_/g, ' ')}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-[0.85rem]">Nothing uses this item yet.</p>
            )}
          </Panel>

          <Panel padded>
            <h2 className="text-heading mb-2 text-[0.95rem] font-semibold">Who can see it</h2>
            <p className="text-muted text-[0.85rem] leading-relaxed">
              {isPublic
                ? 'A published page uses this item, so anyone can fetch it.'
                : 'No published page uses this item. A visitor who knows its address gets “not found”, so a draft’s image stays private until the draft is published.'}
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
