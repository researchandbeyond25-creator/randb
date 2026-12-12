import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { CaseStudyDetail } from '@/components/site/public/Details';
import { getPublishedCaseStudy } from '@/lib/cms/resolve';

export const dynamic = 'force-dynamic';

const LANG = 'bn' as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublishedCaseStudy(slug, LANG);
  if (!found) return { title: 'Research & Beyond', robots: { index: false } };
  return cmsMetadata({
    lang: LANG,
    path: `/case-studies/${slug}`,
    fallbackTitle: found.caseStudy.title,
    fallbackDescription: found.summary || found.caseStudy.problem,
    seo: found.seo,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getPublishedCaseStudy(slug, LANG);
  if (!found) notFound();
  return (
    <PageShell lang={LANG}>
      <CaseStudyDetail
        lang={LANG}
        caseStudy={found.caseStudy}
        summary={found.summary}
        evidenceNote={found.evidenceNote}
        project={found.project}
      />
    </PageShell>
  );
}
