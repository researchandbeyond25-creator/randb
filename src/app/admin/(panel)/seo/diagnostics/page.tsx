import Link from 'next/link';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { seoFindings, type SeoFinding } from '@/lib/seo/diagnostics';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — SEO diagnostics.
 *
 * Every finding on this page is computed from this system's own database. Nothing here
 * fetches a page from the live site, crawls anything, or asks a search engine a question,
 * so nothing here can report whether a page is indexed — only whether this site is asking
 * for it to be.
 */

const GROUPS: { severity: SeoFinding['severity']; title: string; tone: 'danger' | 'warning' | 'info'; blurb: string }[] =
  [
    { severity: 'critical', title: 'Fix these', tone: 'danger', blurb: 'Each one stops a page being found or sends a visitor in a circle.' },
    { severity: 'warning', title: 'Worth looking at', tone: 'warning', blurb: 'Not broken, but a search engine is guessing where you could have told it.' },
    { severity: 'info', title: 'For information', tone: 'info', blurb: 'Deliberate choices and counts, listed so they are visible rather than forgotten.' },
  ];

export default async function SeoDiagnosticsPage() {
  await requirePermission('seo.view');
  const findings = await seoFindings();
  const counts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    warning: findings.filter((f) => f.severity === 'warning').length,
  };

  return (
    <>
      <PageHeader
        title="SEO diagnostics"
        description="What this site is telling search engines, checked against itself."
        meta={
          <>
            {counts.critical > 0 ? <Pill tone="danger">{counts.critical} to fix</Pill> : <Pill tone="success">nothing broken</Pill>}
            {counts.warning > 0 ? <Pill tone="warning">{counts.warning} to look at</Pill> : null}
          </>
        }
      />

      <InlineMessage tone="info">
        These checks read this system&rsquo;s own content and settings. Nothing was requested from the live site and no
        search engine was consulted, so this page cannot tell you whether a page is indexed, ranked or eligible for a
        rich result — only whether the site is asking correctly. Confirming what Google has actually indexed needs
        Search Console, which is outside this panel.
      </InlineMessage>

      {GROUPS.map((group) => {
        const rows = findings.filter((finding) => finding.severity === group.severity);
        if (rows.length === 0) return null;
        return (
          <Panel padded key={group.severity} className="mb-5">
            <PanelHeader
              title={group.title}
              description={group.blurb}
              actions={<Pill tone={group.tone}>{rows.length}</Pill>}
            />
            <ul className="mt-4 space-y-4">
              {rows.map((finding) => (
                <li key={finding.key} className="border-t pt-4 first:border-0 first:pt-0" style={{ borderColor: 'var(--rb-ad-line)' }}>
                  <p className="text-heading font-semibold">{finding.title}</p>
                  <p className="text-muted mt-1 text-[0.88rem]">{finding.detail}</p>
                  {finding.href ? (
                    <Link href={finding.href} className="text-signal mt-2 inline-block text-[0.86rem] font-medium underline-offset-2 hover:underline">
                      Open the screen that fixes this
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}

      <Panel padded>
        <PanelHeader title="What is not checked here" description="Said plainly so the absence is not read as a pass." />
        <ul className="text-muted mt-3 space-y-1.5 text-[0.88rem]">
          <li>Indexing and ranking. No search engine is contacted.</li>
          <li>The live production site. These checks read the database this panel is connected to.</li>
          <li>External links. Nothing outside this site is fetched, so a broken outbound link is not detected.</li>
          <li>Rich results. Structured data is emitted and validated for shape, which is not a promise that any result appears.</li>
          <li>Page speed and Core Web Vitals, which are measured in a browser rather than here.</li>
        </ul>
      </Panel>
    </>
  );
}
