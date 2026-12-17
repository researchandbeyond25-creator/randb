import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { seoFindings, seoSummary } from '@/lib/seo/diagnostics';
import { seoDefaults } from '@/lib/seo/resolve';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — the SEO workspace overview.
 *
 * Counts of what this site is asking search engines to do, and the findings from the local
 * checks. It reports no indexing status and no ranking, because it queries no search
 * engine: "in the sitemap and indexable" is a statement about this site's request, not
 * about anybody's index.
 */
export default async function SeoOverviewPage() {
  await requirePermission('seo.view');
  const [summary, findings, defaults] = await Promise.all([seoSummary(), seoFindings(), seoDefaults('en')]);

  const critical = findings.filter((f) => f.severity === 'critical');
  const warnings = findings.filter((f) => f.severity === 'warning');
  const info = findings.filter((f) => f.severity === 'info');

  return (
    <>
      <PageHeader
        title="SEO"
        description="Titles, descriptions, canonicals, structured data and redirects — for the whole site, in one place."
        meta={
          <>
            <Pill tone="info">{summary.managedRoutes} managed routes</Pill>
            <Pill tone="info">{summary.publishedEntities} published records</Pill>
            <Pill tone={summary.redirectsEnabled > 0 ? 'info' : 'neutral'}>
              {summary.redirectsEnabled} of {summary.redirects} redirects live
            </Pill>
          </>
        }
        actions={<LinkButton href="/admin/seo/diagnostics">Run the checks</LinkButton>}
      />

      <InlineMessage tone="info">
        Nothing here asks a search engine anything. Every figure is about what this site publishes — which pages are
        indexable, what the sitemap lists, where redirects point. Whether a page is indexed, and where it ranks, this
        system cannot see and does not claim.
      </InlineMessage>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Panel padded>
          <PanelHeader title="Site defaults" description="The title suffix, fallback description and organisation identity." />
          <p className="text-muted mt-3 text-[0.86rem]">
            Title suffix: <strong className="text-ink">{defaults.titleSuffix || 'none'}</strong>
          </p>
          <p className="text-muted mt-1.5 text-[0.86rem]">
            Fallback description: {defaults.description ? 'set' : <span className="text-subtle">not set</span>}
          </p>
          <p className="text-muted mt-1.5 text-[0.86rem]">
            Structured data:{' '}
            {defaults.structuredDataEnabled ? <Pill tone="success">on</Pill> : <Pill tone="neutral">off</Pill>}
          </p>
          <div className="mt-4">
            <LinkButton href="/admin/seo/defaults">Edit defaults</LinkButton>
          </div>
        </Panel>

        <Panel padded>
          <PanelHeader title="Pages" description="Per-route titles, descriptions, canonicals and sitemap rules." />
          <p className="text-muted mt-3 text-[0.86rem]">
            {summary.managedRoutes} routes managed here. Entity pages — services, products, projects, case studies —
            keep their SEO fields on the record itself and are edited with the record.
          </p>
          <p className="text-subtle mt-1.5 text-[0.86rem]">
            {summary.noindexEntities} published record{summary.noindexEntities === 1 ? '' : 's'} marked out of search.
          </p>
          <div className="mt-4">
            <LinkButton href="/admin/seo/pages">Edit pages</LinkButton>
          </div>
        </Panel>

        <Panel padded>
          <PanelHeader title="Redirects" description="Moved URLs, and where they now go." />
          <p className="text-muted mt-3 text-[0.86rem]">
            {summary.redirects === 0
              ? 'No redirects. A URL that does not match a page returns "page not found".'
              : `${summary.redirectsEnabled} of ${summary.redirects} are live.`}
          </p>
          <p className="text-subtle mt-1.5 text-[0.86rem]">
            A redirect is applied only when nothing else matches, so one can never shadow a real page.
          </p>
          <div className="mt-4">
            <LinkButton href="/admin/seo/redirects">Manage redirects</LinkButton>
          </div>
        </Panel>
      </div>

      <Panel padded>
        <PanelHeader
          title="What the checks found"
          description="Computed from this site's own content and configuration. Nothing was crawled."
          actions={
            <>
              {critical.length > 0 ? <Pill tone="danger">{critical.length} to fix</Pill> : null}
              {warnings.length > 0 ? <Pill tone="warning">{warnings.length} to look at</Pill> : null}
              <Pill tone="info">{info.length} notes</Pill>
            </>
          }
        />
        {findings.length === 0 ? (
          <p className="text-muted mt-3 text-[0.9rem]">
            Nothing to report. Every managed route has what it needs and no redirect contradicts another.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {[...critical, ...warnings, ...info].slice(0, 8).map((finding) => (
              <li key={finding.key} className="flex flex-wrap items-start gap-2.5">
                <Pill tone={finding.severity === 'critical' ? 'danger' : finding.severity === 'warning' ? 'warning' : 'info'}>
                  {finding.severity === 'critical' ? 'Fix' : finding.severity === 'warning' ? 'Look' : 'Note'}
                </Pill>
                <span className="min-w-[16rem] flex-1">
                  <span className="text-ink block text-[0.9rem] font-medium">{finding.title}</span>
                  <span className="text-muted block text-[0.84rem]">{finding.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {findings.length > 8 ? (
          <div className="mt-4">
            <LinkButton href="/admin/seo/diagnostics">See all {findings.length} findings</LinkButton>
          </div>
        ) : null}
      </Panel>
    </>
  );
}
