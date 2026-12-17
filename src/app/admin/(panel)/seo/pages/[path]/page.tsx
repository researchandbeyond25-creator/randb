import { notFound } from 'next/navigation';
import { saveSeoPage } from '@/app/admin/seo-actions';
import { BilingualField, Field, FormActions, FormGrid, FormSection, Toggle, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { MediaField } from '@/components/admin/kit/MediaField';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { toMediaSummary } from '@/lib/cms/form-context';
import { getMedia } from '@/lib/cms/media';
import { languagePaths } from '@/lib/seo/metadata';
import { resolveSeo, seoPage } from '@/lib/seo/resolve';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — one route's metadata, with a preview of what will actually be published.
 *
 * The preview calls the same resolver the pages call and prints where each value came from.
 * That is the point: a preview that recomputed the fallback hierarchy would eventually
 * disagree with the live pages, and the owner would believe the screen.
 */
export default async function SeoPageEditor({
  params,
  searchParams,
}: {
  params: Promise<{ path: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('seo.edit');
  const flash = await searchParams;
  const path = decodeURIComponent((await params).path);
  const page = await seoPage(path);
  if (!page) notFound();

  const [media, bn, en] = await Promise.all([
    page.og_media_id ? getMedia(page.og_media_id) : Promise.resolve(null),
    resolveSeo({ lang: 'bn', path, fallbackTitle: page.label }),
    resolveSeo({ lang: 'en', path, fallbackTitle: page.label }),
  ]);
  const paths = languagePaths(path);

  return (
    <>
      <PageHeader
        title={page.label}
        description={`Metadata for ${paths.bn} and ${paths.en}.`}
        meta={
          <>
            <Pill tone={page.noindex ? 'warning' : 'success'}>{page.noindex ? 'noindex' : 'indexable'}</Pill>
            <Pill tone={page.in_sitemap ? 'info' : 'neutral'}>{page.in_sitemap ? 'in sitemap' : 'not in sitemap'}</Pill>
          </>
        }
      />

      {flash.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {flash.error}
        </InlineMessage>
      ) : flash.saved ? (
        <InlineMessage tone="success" className="mb-5">
          {flash.saved}
        </InlineMessage>
      ) : null}

      <Panel padded className="mb-5">
        <PanelHeader
          title="What is published now"
          description="Produced by the same resolver the public pages use, so this is what a crawler sees — not a separate guess."
        />
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          {[
            { lang: 'Bangla', resolved: bn, url: paths.bn },
            { lang: 'English', resolved: en, url: paths.en },
          ].map((entry) => (
            <div key={entry.lang} className="rounded-[10px] border p-3.5" style={{ borderColor: 'var(--rb-ad-line)' }}>
              <p className="text-subtle text-[0.78rem] font-semibold tracking-wide uppercase">{entry.lang}</p>
              <p className="mt-2 text-[1rem] leading-snug text-[#1a56db] dark:text-[#8ab4f8]">{entry.resolved.fullTitle}</p>
              <p className="text-subtle mt-1 font-mono text-[0.78rem]">{entry.url}</p>
              <p className="text-muted mt-1.5 text-[0.86rem] leading-relaxed">
                {entry.resolved.description || <span className="text-subtle">No description — a search engine will write a snippet from the page.</span>}
              </p>
              <dl className="text-subtle mt-3 space-y-0.5 text-[0.78rem]">
                <div>title: {entry.resolved.sources.title}</div>
                <div>description: {entry.resolved.sources.description}</div>
                <div>canonical: {entry.resolved.canonicalPath} ({entry.resolved.sources.canonical})</div>
                <div>sharing image: {entry.resolved.sources.ogImage}</div>
              </dl>
            </div>
          ))}
        </div>
      </Panel>

      <form action={saveSeoPage} className="space-y-5">
        <input type="hidden" name="path" value={page.path} />

        <FormSection title="Title and description" description="Leave a field empty to keep the page's own heading or summary.">
          <BilingualField
            label="Title"
            baseName="title"
            render={(name) => (
              <input
                {...fieldProps(name)}
                type="text"
                maxLength={120}
                className="ad-input"
                defaultValue={name.endsWith('_bn') ? page.title_bn : page.title_en}
              />
            )}
          />
          <div className="mt-4">
            <BilingualField
              label="Description"
              baseName="description"
              hint="Around 150 characters reads fully in most results. Longer is not wrong; it is simply cut."
              render={(name) => (
                <textarea
                  {...fieldProps(name)}
                  rows={2}
                  maxLength={320}
                  className="ad-input"
                  defaultValue={name.endsWith('_bn') ? page.description_bn : page.description_en}
                />
              )}
            />
          </div>
        </FormSection>

        <FormSection
          title="Sharing"
          description="What appears when a link to this page is pasted into a chat or a social post. Empty fields fall back to the title and description above."
        >
          <BilingualField
            label="Sharing title"
            baseName="og_title"
            render={(name) => (
              <input
                {...fieldProps(name)}
                type="text"
                maxLength={120}
                className="ad-input"
                defaultValue={name.endsWith('_bn') ? page.og_title_bn : page.og_title_en}
              />
            )}
          />
          <div className="mt-4">
            <BilingualField
              label="Sharing description"
              baseName="og_description"
              render={(name) => (
                <textarea
                  {...fieldProps(name)}
                  rows={2}
                  maxLength={320}
                  className="ad-input"
                  defaultValue={name.endsWith('_bn') ? page.og_description_bn : page.og_description_en}
                />
              )}
            />
          </div>
          <div className="mt-4">
            <MediaField
              name="og_media_id"
              label="Sharing image"
              accept="image"
              initial={media ? toMediaSummary(media) : null}
            />
          </div>
        </FormSection>

        <FormSection
          title="Search engines and the sitemap"
          description="A canonical can only point at a path on this site; the column refuses anything else, so this cannot send authority to another domain."
        >
          <FormGrid>
            <Field
              label="Canonical path"
              name="canonical"
              optionalNote
              hint="Empty means “this page”, which is right unless two routes genuinely show the same content."
            >
              <input
                {...fieldProps('canonical', { hint: true })}
                type="text"
                maxLength={300}
                className="ad-input font-mono text-[0.84rem]"
                defaultValue={page.canonical}
                placeholder="/services"
              />
            </Field>
            <Field label="Sitemap priority" name="sitemap_priority" hint="0.0 to 1.0. A hint only; crawlers largely ignore it.">
              <input
                {...fieldProps('sitemap_priority', { hint: true })}
                type="number"
                min="0"
                max="1"
                step="0.1"
                className="ad-input"
                defaultValue={Number(page.sitemap_priority).toFixed(1)}
              />
            </Field>
          </FormGrid>
          <div className="mt-4 space-y-3">
            <Toggle
              name="in_sitemap"
              label="List in the sitemap"
              hint="Both language versions are listed together."
              defaultChecked={page.in_sitemap}
            />
            <Toggle
              name="noindex"
              label="Keep out of search engines"
              hint="Sends noindex. Cannot be combined with the sitemap: the two would contradict each other."
              defaultChecked={page.noindex}
            />
            <Toggle
              name="nofollow"
              label="Do not follow links from this page"
              hint="Rarely needed. Sends nofollow for every link on the page."
              defaultChecked={page.nofollow}
            />
          </div>
        </FormSection>

        <FormActions submitLabel="Save metadata" cancelHref="/admin/seo/pages" />
      </form>
    </>
  );
}
