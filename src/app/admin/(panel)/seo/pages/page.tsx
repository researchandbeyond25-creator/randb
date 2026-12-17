import Link from 'next/link';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { seoPages } from '@/lib/seo/resolve';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — per-route metadata.
 *
 * Only the routes that are not a CMS record live here: the homepage, the collection
 * indexes, the legal pages. A service, product, project or case study keeps its SEO fields
 * on the record, edited with the record, because that is where the person writing the page
 * already is — and duplicating them here would create two places to disagree.
 */
export default async function SeoPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('seo.view');
  const flash = await searchParams;
  const pages = await seoPages();

  return (
    <>
      <PageHeader
        title="Page metadata"
        description="Titles, descriptions, canonicals and sitemap rules for the routes that are not CMS records."
        meta={<Pill tone="info">{pages.length} routes</Pill>}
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

      <InlineMessage tone="info">
        A route is listed by its Bangla path. The English page at <code>/en</code> + that path shares the record: they
        are one page in two languages, each with its own title and description.
      </InlineMessage>

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="Managed routes"
            description="An empty title or description is not a fault — the page falls back to its own heading or summary, which is usually what you want."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Routes with their own metadata"
            rows={pages}
            rowKey={(row) => row.path}
            empty={{ title: 'No managed routes', hint: 'Migration 0010 seeds the routes this release ships.' }}
            columns={[
              {
                key: 'label',
                header: 'Page',
                cell: (row) => (
                  <>
                    <Link href={`/admin/seo/pages/${encodeURIComponent(row.path)}`} className="text-ink font-medium underline">
                      {row.label}
                    </Link>
                    <span className="text-subtle block font-mono text-[0.78rem]">{row.path}</span>
                  </>
                ),
              },
              {
                key: 'title',
                header: 'Title',
                cell: (row) =>
                  row.title_en || row.title_bn ? (
                    <span className="text-[0.86rem]">{row.title_en || row.title_bn}</span>
                  ) : (
                    <span className="text-subtle text-[0.84rem]">falls back to the page heading</span>
                  ),
              },
              {
                key: 'description',
                header: 'Description',
                cell: (row) =>
                  row.description_en || row.description_bn ? (
                    <Pill tone="success">set</Pill>
                  ) : (
                    <span className="text-subtle text-[0.84rem]">none</span>
                  ),
              },
              {
                key: 'robots',
                header: 'Search engines',
                cell: (row) =>
                  row.noindex ? (
                    <Pill tone="warning">noindex</Pill>
                  ) : row.nofollow ? (
                    <Pill tone="warning">nofollow</Pill>
                  ) : (
                    <Pill tone="success">indexable</Pill>
                  ),
              },
              {
                key: 'sitemap',
                header: 'Sitemap',
                cell: (row) =>
                  row.in_sitemap ? (
                    <span className="text-[0.86rem]">listed, priority {Number(row.sitemap_priority).toFixed(1)}</span>
                  ) : (
                    <span className="text-subtle text-[0.84rem]">excluded</span>
                  ),
              },
            ]}
          />
        </div>
      </Panel>
    </>
  );
}
