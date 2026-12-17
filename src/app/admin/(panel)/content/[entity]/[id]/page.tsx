import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import DeleteButton from '@/components/admin/DeleteButton';
import { RenderGroups } from '@/components/admin/cms/Fields';
import TechnologyList from '@/components/admin/cms/TechnologyList';
import { PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { FormActions, LangNote } from '@/components/admin/kit/form';
import {
  archiveContentRecord,
  deleteContentRecord,
  duplicateContentRecord,
  publishContentRecord,
  saveContentRecord,
  unpublishContentRecord,
} from '@/app/admin/cms-actions';
import { buildFieldContext } from '@/lib/cms/form-context';
import { getRecord } from '@/lib/cms/records';
import { allFields, entityByKey } from '@/lib/cms/schema';
import { publicationState } from '@/lib/cms/publish';
import { formatDateTime } from '@/lib/format';

/**
 * GP-04 — the editor every business module shares.
 *
 * One form, built from the entity's field descriptions, with the same lifecycle on
 * every record: save keeps it a draft, publish copies it to the website, taking it off
 * the website keeps the draft, and archive removes it from both without deleting it.
 *
 * Saving never touches the published snapshot. That is the whole of the "edit a
 * published record without exposing the changes" requirement: the live columns are the
 * draft, the snapshot is what visitors read, and only Publish moves one to the other.
 */

export const dynamic = 'force-dynamic';

const STATE_LABEL = {
  draft: 'Draft — not on the website',
  published: 'On the website',
  'published-with-changes': 'On the website, with unpublished changes',
  archived: 'Archived',
} as const;

const STATE_TONE = {
  draft: 'neutral',
  published: 'success',
  'published-with-changes': 'warning',
  archived: 'neutral',
} as const;

export default async function ContentRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ entity: string; id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const { entity, id: rawId } = await params;
  const flash = await searchParams;

  const def = entityByKey(entity);
  if (!def) notFound();

  const base = `/admin/content/${def.key}`;
  const isNew = rawId === 'new';
  const id = isNew ? 0 : Number(rawId);
  const row = isNew ? null : await getRecord(def, id);
  if (!isNew && !row) notFound();

  const fields = allFields(def);
  const ctx = await buildFieldContext(fields, row ?? {});
  const state = row ? publicationState(row) : 'draft';
  const slug = typeof row?.slug === 'string' ? row.slug : '';

  return (
    <>
      <PageHeader
        title={isNew ? `Add ${def.singular.toLowerCase()}` : String(row?.[def.listColumns.find((c) => c.primary)?.name ?? 'id'] || `${def.singular} #${id}`)}
        description={def.description}
        meta={
          isNew ? null : (
            <span className="flex flex-wrap items-center gap-2">
              <Pill tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Pill>
              {row?.published_at ? (
                <span className="text-muted text-[0.84rem]">
                  Published {formatDateTime(row.published_at)}
                </span>
              ) : null}
            </span>
          )
        }
        actions={
          <span className="flex flex-wrap gap-2">
            <Link href={base} className="ad-btn ad-btn-ghost">
              Back to {def.plural.toLowerCase()}
            </Link>
            {def.publicPath && state !== 'draft' && slug ? (
              <a href={`${def.publicPath}/${slug}`} target="_blank" rel="noreferrer" className="ad-btn ad-btn-ghost">
                View on the website
              </a>
            ) : null}
          </span>
        }
      />
      <Flash saved={flash.saved} error={flash.error} />

      {state === 'published-with-changes' ? (
        <InlineMessage tone="warning" className="mb-5">
          Your edits are saved but not published. Visitors still see the version published
          {row?.published_at ? ` ${formatDateTime(row.published_at)}` : ''}. Publish below when you are ready.
        </InlineMessage>
      ) : null}
      {state === 'archived' ? (
        <InlineMessage tone="info" className="mb-5">
          This record is archived: it is off the website and out of the main list, but nothing has been deleted.
          Publishing it puts it back.
        </InlineMessage>
      ) : null}

      <form action={saveContentRecord} className="space-y-5">
        <input type="hidden" name="entity" value={def.key} />
        {isNew ? null : <input type="hidden" name="id" value={id} />}
        <Panel padded>
          <LangNote />
        </Panel>
        <RenderGroups groups={def.groups} row={row ?? {}} ctx={ctx} />
        <FormActions submitLabel={isNew ? `Create as draft` : 'Save as draft'} cancelHref={base} />
      </form>

      {/* A technology group's tools are rows under it, not records of their own. */}
      {!isNew && def.key === 'technology' ? <TechnologyList groupId={id} /> : null}

      {isNew ? null : (
        <Panel padded className="mt-5">
          <h2 className="text-heading text-[0.95rem] font-semibold">Publishing</h2>
          <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
            Publishing takes a copy of this record as it stands now and puts that copy on the website. Later edits
            stay private until you publish again.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <form action={publishContentRecord}>
              <input type="hidden" name="entity" value={def.key} />
              <input type="hidden" name="id" value={id} />
              <button type="submit" className="ad-btn ad-btn-primary">
                {state === 'draft' || state === 'archived' ? 'Publish' : 'Publish the changes'}
              </button>
            </form>
            {state === 'published' || state === 'published-with-changes' ? (
              <form action={unpublishContentRecord}>
                <input type="hidden" name="entity" value={def.key} />
                <input type="hidden" name="id" value={id} />
                <button type="submit" className="ad-btn ad-btn-ghost">
                  Take off the website
                </button>
              </form>
            ) : null}
            <form action={duplicateContentRecord}>
              <input type="hidden" name="entity" value={def.key} />
              <input type="hidden" name="id" value={id} />
              <button type="submit" className="ad-btn ad-btn-ghost">
                Make a copy
              </button>
            </form>
          </div>
        </Panel>
      )}

      {isNew ? null : (
        <Panel padded className="mt-5">
          <h2 className="text-heading text-[0.95rem] font-semibold">Removing it</h2>
          <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
            Archiving is the safe choice: the record leaves the website and the main list but is kept, along with
            anything pointing at it. Deleting is permanent.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {state === 'archived' ? null : (
              <form action={archiveContentRecord}>
                <input type="hidden" name="entity" value={def.key} />
                <input type="hidden" name="id" value={id} />
                <button type="submit" className="ad-btn ad-btn-ghost">
                  Archive
                </button>
              </form>
            )}
            <form action={deleteContentRecord}>
              <input type="hidden" name="entity" value={def.key} />
              <input type="hidden" name="id" value={id} />
              <DeleteButton
                label="Delete permanently"
                title={`Delete this ${def.singular.toLowerCase()}?`}
                confirmText="The record and its published copy are removed for good. Archive it instead if you may want it back."
                confirmWord="delete"
              />
            </form>
          </div>
        </Panel>
      )}
    </>
  );
}
