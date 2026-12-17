import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import Flash from '@/components/admin/Flash';
import SectionOrder, { type SectionItem } from '@/components/admin/cms/SectionOrder';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { IconInfo } from '@/components/admin/icons';
import { publishHomePage, reorderHomeSections, resetHomePage, unpublishHomePage } from '@/app/admin/cms-actions';
import { capabilitiesOf, DEFAULT_PROPS, getDraftSections, pageState } from '@/lib/cms/page';
import { getBusinessContent } from '@/lib/cms/resolve';
import { getLandingData } from '@/lib/data';
import { defaultBusinessContent } from '@/lib/content/defaults';
import { isSectionRenderable } from '@/lib/content/sections';
import { SECTION_LABELS, SECTION_SOURCES } from '@/lib/cms/section-labels';
import { formatDateTime } from '@/lib/format';

/**
 * GP-04 — the Website Page Builder.
 *
 * This replaces the GP-03 read-only Section Manager. Three things are now real:
 *
 *  - The order and the visibility of every section are stored and applied.
 *  - Each section has its own properties screen, offering only the controls its
 *    component actually implements.
 *  - Draft and published are separate. Editing changes nothing a visitor sees until the
 *    page is published, and the preview shows the draft in both languages, both themes
 *    and three widths.
 *
 * "Hidden — no content" is still shown, and still comes from `isSectionRenderable` —
 * the same function the public page calls. A section with nothing to show stays off the
 * page whatever this screen says, so a heading never appears above blank space.
 */

export const dynamic = 'force-dynamic';

export default async function PageBuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;

  const [rows, state, landing, published] = await Promise.all([
    getDraftSections(),
    pageState(),
    getLandingData('en'),
    getBusinessContent('en', 'draft'),
  ]);

  // The draft's own content, with the built-in pillars standing in exactly as the
  // public page does, so "hidden — no content" here means the same thing there.
  const fallback = defaultBusinessContent('en');
  const business = {
    ...published,
    capabilities: published.capabilities.length ? published.capabilities : fallback.capabilities,
  };

  const items: SectionItem[] = rows.map((row) => {
    const props = row.props;
    const changed = (Object.keys(DEFAULT_PROPS) as (keyof typeof DEFAULT_PROPS)[]).filter((key) =>
      Array.isArray(props[key])
        ? (props[key] as unknown[]).length > 0
        : props[key] !== DEFAULT_PROPS[key],
    ).length;
    const headings = [
      row.heading_kicker_bn,
      row.heading_kicker_en,
      row.heading_title_bn,
      row.heading_title_en,
      row.heading_lead_bn,
      row.heading_lead_en,
    ].filter((v) => v.trim()).length;

    return {
      key: row.key,
      label: SECTION_LABELS[row.key],
      enabled: row.enabled,
      structural: row.structural,
      renderable: isSectionRenderable(row.key, business, landing),
      source: capabilitiesOf(row.key).length ? SECTION_SOURCES[row.key] : `${SECTION_SOURCES[row.key]} · no layout settings`,
      propertyCount: changed + (headings ? 1 : 0),
    };
  });

  const showing = items.filter((i) => i.enabled && i.renderable).length;

  return (
    <>
      <PageHeader
        title="Homepage"
        description="The order of the page, which sections appear, and each section's own settings."
        meta={
          <span className="flex flex-wrap items-center gap-2">
            {state.publishedAt ? (
              state.dirty ? (
                <Pill tone="warning">Published, with unpublished changes</Pill>
              ) : (
                <Pill tone="success">Published</Pill>
              )
            ) : (
              <Pill tone="neutral">Never published — the standard layout is live</Pill>
            )}
            <span className="text-muted text-[0.86rem]">{showing} sections showing</span>
          </span>
        }
        actions={
          <Link href="/admin/pages/home/preview" className="ad-btn ad-btn-ghost">
            Preview the draft
          </Link>
        }
      />
      <Flash saved={flash.saved} deleted={flash.deleted} error={flash.error} />

      {state.dirty && state.publishedAt ? (
        <InlineMessage tone="warning" className="mb-5">
          Your changes are saved as a draft. The website still shows what was published
          {` ${formatDateTime(state.publishedAt)}`}. Publish below to apply them.
        </InlineMessage>
      ) : null}

      <Panel className="mb-5 overflow-hidden">
        <PanelHeader
          title="Publishing"
          description="Publishing applies the whole page at once, so a visitor never sees a half-applied change."
        />
        <div className="flex flex-wrap items-center gap-2 p-4">
          <form action={publishHomePage}>
            <button type="submit" className="ad-btn ad-btn-primary">
              Publish the page
            </button>
          </form>
          {state.publishedAt ? (
            <form action={unpublishHomePage}>
              <button type="submit" className="ad-btn ad-btn-ghost">
                Return to the standard layout
              </button>
            </form>
          ) : null}
          <form action={resetHomePage}>
            <button type="submit" className="ad-btn ad-btn-ghost">
              Reset the draft
            </button>
          </form>
        </div>
      </Panel>

      <form action={reorderHomeSections}>
        <Panel className="overflow-hidden">
          <PanelHeader title="Section order" description="Open a section to change its wording and layout." />
          <SectionOrder items={items} />
        </Panel>
      </form>

      <Panel padded className="mt-5">
        <h2 className="text-heading flex items-center gap-2 text-[0.95rem] font-semibold">
          <IconInfo size={15} />
          Why a section says “no content”
        </h2>
        <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
          A section stays off the homepage until it has something real to show, so a heading never appears above
          blank space. Publish a record in the matching business module and the section appears on its own — no
          switch to flip here.
        </p>
        <p className="text-muted mt-3 text-[0.88rem] leading-relaxed">
          “Always on” marks the parts of the page that carry the site’s navigation and its enquiry form. Their
          wording and layout can be changed; they cannot be switched off.
        </p>
      </Panel>
    </>
  );
}
