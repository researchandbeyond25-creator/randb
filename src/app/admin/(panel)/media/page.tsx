import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import Flash from '@/components/admin/Flash';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { FilterBar, Pagination, SearchField } from '@/components/admin/kit/controls';
import { Field, fieldProps, FormGrid } from '@/components/admin/kit/form';
import { IconImage } from '@/components/admin/icons';
import { addVideoMedia, uploadMedia } from '@/app/admin/cms-actions';
import { ACCEPTED_EXTENSIONS, listMedia, maxMediaBytes, mediaUrl, MEDIA_FOLDERS } from '@/lib/cms/media';
import { formatBytes } from '@/lib/format';

/**
 * GP-04 — the central Media Library.
 *
 * One place for every website image and document. Uploading happens here and nowhere
 * else, which is what makes a single ALT text per asset possible: a content form picks
 * an id, so correcting a description here corrects it everywhere the asset is used.
 *
 * Two things this screen deliberately does not do:
 *
 *  - It never lists inquiry attachments. Those live under a different storage prefix,
 *    are served by a different admin-only route, and are confidential customer files.
 *    Mixing them into a website media browser is how a private attachment ends up in a
 *    published page.
 *  - It does not accept SVG, HTML or anything executable. An SVG served from the site's
 *    own origin is a same-origin script, and there is no sanitiser here to make one
 *    safe, so the format is refused rather than half-handled.
 */

export const dynamic = 'force-dynamic';

type Params = {
  q?: string;
  kind?: string;
  folder?: string;
  page?: string;
  view?: string;
  saved?: string;
  deleted?: string;
  error?: string;
};

function hrefWith(current: Params, patch: Partial<Params>): string {
  const next = new URLSearchParams();
  const merged = { ...current, ...patch, saved: undefined, deleted: undefined, error: undefined };
  for (const [key, value] of Object.entries(merged)) {
    if (value) next.set(key, String(value));
  }
  const qs = next.toString();
  return qs ? `/admin/media?${qs}` : '/admin/media';
}

export default async function MediaLibraryPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePermission('media.view');
  const params = await searchParams;
  const view = params.view === 'list' ? 'list' : 'grid';
  const page = Number(params.page) || 1;

  const result = await listMedia({
    search: params.q,
    kind: params.kind,
    folder: params.folder,
    page,
    perPage: view === 'list' ? 24 : 24,
  });

  const maxMb = Math.round(maxMediaBytes() / (1024 * 1024));

  return (
    <>
      <PageHeader
        title="Media library"
        description="Every image and document the website uses. Alternative text is set here, once per file."
        meta={
          <span className="text-muted text-[0.86rem]">
            {result.total} item{result.total === 1 ? '' : 's'}
          </span>
        }
      />
      <Flash saved={params.saved} deleted={params.deleted} error={params.error} />

      <Panel className="mb-5 overflow-hidden">
        <PanelHeader title="Add a file" description={`Up to ${maxMb} MB. Accepted: ${ACCEPTED_EXTENSIONS.join(', ')}.`} />
        <form action={uploadMedia} encType="multipart/form-data" className="space-y-4 p-4">
          <FormGrid cols={2}>
            <Field label="File" name="file" required hint="Checked by its actual content, not its name.">
              <input
                {...fieldProps('file', { hint: true, required: true })}
                type="file"
                className="ad-input"
                accept={ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(',')}
              />
            </Field>
            <Field label="Folder" name="folder" hint="For finding it again. It does not affect the website.">
              <select {...fieldProps('folder', { hint: true })} className="ad-input" defaultValue="general">
                {MEDIA_FOLDERS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </Field>
          </FormGrid>
          <Field label="Name" name="title" hint="What you will recognise it by in this library.">
            <input {...fieldProps('title', { hint: true })} className="ad-input" maxLength={160} />
          </Field>
          <FormGrid cols={2}>
            <Field
              label="Description (Bangla)"
              name="alt_bn"
              hint="Read aloud to anyone using a screen reader. Leave empty only for pure decoration."
            >
              <input {...fieldProps('alt_bn', { hint: true })} className="ad-input" maxLength={220} />
            </Field>
            <Field label="Description (English)" name="alt_en">
              <input {...fieldProps('alt_en')} className="ad-input" maxLength={220} />
            </Field>
          </FormGrid>
          <div className="flex justify-end">
            <button type="submit" className="ad-btn ad-btn-primary">
              Upload
            </button>
          </div>
        </form>
      </Panel>

      <Panel className="mb-5 overflow-hidden">
        <PanelHeader
          title="Add a video"
          description="YouTube and Vimeo only. The video stays on their player; nothing is downloaded to this server."
        />
        <form action={addVideoMedia} className="space-y-4 p-4">
          <Field label="Video address" name="external_url" required>
            <input {...fieldProps('external_url', { required: true })} className="ad-input" placeholder="https://www.youtube.com/watch?v=…" />
          </Field>
          <FormGrid cols={2}>
            <Field label="Name" name="title">
              <input {...fieldProps('title')} className="ad-input" maxLength={160} />
            </Field>
            <Field label="Description (English)" name="alt_en">
              <input {...fieldProps('alt_en')} className="ad-input" maxLength={220} />
            </Field>
          </FormGrid>
          <input type="hidden" name="alt_bn" value="" />
          <div className="flex justify-end">
            <button type="submit" className="ad-btn ad-btn-ghost">
              Add video
            </button>
          </div>
        </form>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <form method="get" className="min-w-[14rem] flex-1">
            {params.kind ? <input type="hidden" name="kind" value={params.kind} /> : null}
            {params.folder ? <input type="hidden" name="folder" value={params.folder} /> : null}
            {params.view ? <input type="hidden" name="view" value={params.view} /> : null}
            <SearchField
              name="q"
              label="Search the media library"
              defaultValue={params.q ?? ''}
              placeholder="Search by name or description"
            />
          </form>
          <span className="flex gap-2">
            <Link href={hrefWith(params, { view: 'grid' })} className={`ad-btn ${view === 'grid' ? 'ad-btn-primary' : 'ad-btn-ghost'}`}>
              Grid
            </Link>
            <Link href={hrefWith(params, { view: 'list' })} className={`ad-btn ${view === 'list' ? 'ad-btn-primary' : 'ad-btn-ghost'}`}>
              List
            </Link>
          </span>
        </div>

        <div className="px-4 pb-2">
          <FilterBar
            label="Filter by type"
            active={params.kind ?? ''}
            options={[
              { value: '', label: 'All' },
              { value: 'image', label: 'Images' },
              { value: 'document', label: 'Documents' },
              { value: 'video', label: 'Videos' },
            ]}
            hrefFor={(value) => hrefWith(params, { kind: value, page: undefined })}
          />
        </div>
        <div className="px-4 pb-4">
          <FilterBar
            label="Filter by folder"
            active={params.folder ?? ''}
            options={[{ value: '', label: 'All' }, ...MEDIA_FOLDERS.map((f) => ({ value: f, label: f }))]}
            hrefFor={(value) => hrefWith(params, { folder: value, page: undefined })}
          />
        </div>

        {!result.rows.length ? (
          <EmptyState
            icon={<IconImage size={24} />}
            title="Nothing here yet"
            hint="Upload an image above. Content forms choose from this library rather than asking for a file path."
          />
        ) : view === 'grid' ? (
          <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.rows.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/media/${m.id}`} className="ad-card block overflow-hidden">
                  <span
                    className="flex aspect-[4/3] items-center justify-center overflow-hidden"
                    style={{ background: 'var(--rb-ad-head)' }}
                  >
                    {m.kind === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(m.id)} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-subtle text-[0.8rem] uppercase">{m.kind}</span>
                    )}
                  </span>
                  <span className="block p-3">
                    <span className="text-heading block truncate text-[0.88rem] font-semibold">
                      {m.title || m.original_name}
                    </span>
                    <span className="text-subtle mt-1 block truncate text-[0.78rem]">
                      {m.folder} · {formatBytes(Number(m.size_bytes))}
                      {m.width && m.height ? ` · ${m.width}×${m.height}` : ''}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      {m.usage_count > 0 ? (
                        <Pill tone="info">
                          Used {m.usage_count}×
                        </Pill>
                      ) : (
                        <Pill tone="neutral">Unused</Pill>
                      )}
                      {m.kind === 'image' && !m.alt_en.trim() && !m.alt_bn.trim() ? (
                        <Pill tone="warning">No description</Pill>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className="ad-th">Name</th>
                  <th className="ad-th">Type</th>
                  <th className="ad-th">Folder</th>
                  <th className="ad-th">Size</th>
                  <th className="ad-th">Used by</th>
                  <th className="ad-th">Description</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((m) => (
                  <tr key={m.id}>
                    <td className="ad-td">
                      <Link href={`/admin/media/${m.id}`} className="font-semibold underline">
                        {m.title || m.original_name}
                      </Link>
                    </td>
                    <td className="ad-td">{m.kind}</td>
                    <td className="ad-td">{m.folder}</td>
                    <td className="ad-td tabular-nums">{m.kind === 'video' ? '—' : formatBytes(Number(m.size_bytes))}</td>
                    <td className="ad-td tabular-nums">{m.usage_count}</td>
                    <td className="ad-td">
                      {m.kind !== 'image' ? (
                        '—'
                      ) : m.alt_en.trim() || m.alt_bn.trim() ? (
                        <Pill tone="success">Set</Pill>
                      ) : (
                        <Pill tone="warning">Missing</Pill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {result.pages > 1 ? (
          <div className="p-4">
            <Pagination
              page={result.page}
              pageCount={result.pages}
              total={result.total}
              pageSize={result.perPage}
              hrefFor={(p) => hrefWith(params, { page: String(p) })}
            />
          </div>
        ) : null}
      </Panel>

      <InlineMessage tone="info" className="mt-5">
        Customer files attached to a project request are not shown here. They are confidential, stored separately
        and only ever downloadable from the request itself.
      </InlineMessage>
    </>
  );
}
