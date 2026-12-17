import { saveSeoDefaults } from '@/app/admin/seo-actions';
import { BilingualField, Field, FormActions, FormGrid, FormSection, Toggle, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { MediaField } from '@/components/admin/kit/MediaField';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { getMedia } from '@/lib/cms/media';
import { toMediaSummary } from '@/lib/cms/form-context';
import { queryOne } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Row = {
  title_suffix_bn: string;
  title_suffix_en: string;
  description_bn: string;
  description_en: string;
  og_media_id: number | null;
  organization_name: string;
  organization_legal_name: string;
  organization_email: string;
  organization_phone: string;
  organization_area: string;
  same_as: unknown;
  structured_data_enabled: boolean;
};

/**
 * GP-07.2 — the site-wide SEO defaults, and the organisation identity behind structured
 * data.
 *
 * The identity fields are the ones that end up in a published `Organization` document, so
 * the form says what each will be used for. Fields this system has no verified value for —
 * a street address, reviews, ratings, prices, awards, credentials — are not here, and the
 * note at the bottom says why rather than leaving their absence to be read as an oversight.
 */
export default async function SeoDefaultsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('seo.edit');
  const flash = await searchParams;
  const row = await queryOne<Row>('SELECT * FROM seo_defaults WHERE id');
  const media = row?.og_media_id ? await getMedia(row.og_media_id) : null;
  const sameAs = Array.isArray(row?.same_as) ? (row.same_as as string[]) : [];

  return (
    <>
      <PageHeader
        title="Site defaults"
        description="What every page inherits when it sets nothing of its own."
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

      <form action={saveSeoDefaults} className="space-y-5">
        <FormSection
          title="Titles and descriptions"
          description="The suffix is appended to every page title, after a vertical bar. The description is used only where a page and its route both have none."
        >
          <BilingualField
            label="Title suffix"
            baseName="title_suffix"
            hint="Usually the business name. A page titled “Services” becomes “Services | Research & Beyond”."
            render={(name) => (
              <input
                {...fieldProps(name)}
                type="text"
                maxLength={120}
                className="ad-input"
                defaultValue={name.endsWith('_bn') ? row?.title_suffix_bn : row?.title_suffix_en}
              />
            )}
          />
          <div className="mt-4">
            <BilingualField
              label="Fallback description"
              baseName="description"
              hint="Left empty, a page with no description of its own is published without one — which lets a search engine write a snippet from the page instead of showing a sentence this system invented."
              render={(name) => (
                <textarea
                  {...fieldProps(name)}
                  rows={2}
                  maxLength={320}
                  className="ad-input"
                  defaultValue={name.endsWith('_bn') ? row?.description_bn : row?.description_en}
                />
              )}
            />
          </div>
        </FormSection>

        <FormSection
          title="Sharing image"
          description="Shown when a link to this site is pasted into a chat or a social post, for any page that has no image of its own."
        >
          <MediaField
            name="og_media_id"
            label="Default sharing image"
            accept="image"
            hint="1200 × 630 is the size every platform crops from cleanly. Without one, the brand card shipped with the site is used."
            initial={media ? toMediaSummary(media) : null}
          />
        </FormSection>

        <FormSection
          title="Organisation identity"
          description="Published as structured data, which is read by machines rather than people. Everything here becomes a public claim about this business, so leave a field empty rather than approximating it."
        >
          <FormGrid>
            <Field label="Name" name="organization_name" required>
              <input
                {...fieldProps('organization_name', { required: true })}
                type="text"
                maxLength={200}
                className="ad-input"
                defaultValue={row?.organization_name}
              />
            </Field>
            <Field label="Registered legal name" name="organization_legal_name" optionalNote>
              <input
                {...fieldProps('organization_legal_name')}
                type="text"
                maxLength={200}
                className="ad-input"
                defaultValue={row?.organization_legal_name}
              />
            </Field>
            <Field label="Contact email" name="organization_email" optionalNote>
              <input
                {...fieldProps('organization_email')}
                type="email"
                maxLength={200}
                className="ad-input"
                defaultValue={row?.organization_email}
              />
            </Field>
            <Field label="Contact phone" name="organization_phone" optionalNote>
              <input
                {...fieldProps('organization_phone')}
                type="text"
                maxLength={60}
                className="ad-input"
                defaultValue={row?.organization_phone}
              />
            </Field>
          </FormGrid>
          <div className="mt-4">
            <Field
              label="Area served"
              name="organization_area"
              hint="Where the business works, e.g. “Bangladesh”. This is not an address: no postal address is published, because this system holds no verified one."
            >
              <input
                {...fieldProps('organization_area', { hint: true })}
                type="text"
                maxLength={200}
                className="ad-input"
                defaultValue={row?.organization_area}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field
              label="Official profiles"
              name="same_as"
              hint="One https address per line. Only add accounts this business genuinely controls — these tell a search engine which profiles are the same organisation."
            >
              <textarea
                {...fieldProps('same_as', { hint: true })}
                rows={3}
                className="ad-input font-mono text-[0.84rem]"
                defaultValue={sameAs.join('\n')}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Toggle
              name="structured_data_enabled"
              label="Publish structured data"
              hint="Emits Organization, WebSite, BreadcrumbList and Service blocks. Switched off, no block is emitted anywhere."
              defaultChecked={row?.structured_data_enabled ?? false}
            />
          </div>
        </FormSection>

        <InlineMessage tone="info">
          Four types are published and no others: Organization, WebSite, BreadcrumbList and Service. Reviews, star
          ratings, prices, offers, awards, a postal address and professional credentials are deliberately never
          emitted, because this system holds no verified record of any of them and structured data is believed by
          machines without being read by a person. Valid structured data makes a page eligible for a richer search
          result; whether one appears is Google&rsquo;s decision and is never promised here.
        </InlineMessage>

        <FormActions submitLabel="Save defaults" cancelHref="/admin/seo" />
      </form>
    </>
  );
}
