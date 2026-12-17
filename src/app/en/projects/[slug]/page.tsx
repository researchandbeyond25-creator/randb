import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ProjectDetailView } from '@/components/site/public/Details';
import { getPublishedProject } from '@/lib/cms/resolve';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { BreadcrumbStructuredData, detailTrail } from '@/components/site/StructuredData';

export const dynamic = 'force-dynamic';

const LANG = 'en' as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublishedProject(slug, LANG);
  if (!found) return { title: 'Research & Beyond', robots: { index: false } };
  return cmsMetadata({
    lang: LANG,
    path: `/projects/${slug}`,
    fallbackTitle: found.project.title,
    fallbackDescription: found.project.summary,
    seo: found.seo,
  });
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PageQuery>;
}) {
  // GP-05: carried into this page's enquiry buttons so a campaign click that lands on a
  // detail page is still attributed when the visitor reaches the form.
  const campaign = campaignQuery(await searchParams);
  const { slug } = await params;
  const found = await getPublishedProject(slug, LANG);
  if (!found) notFound();
  return (
    <PageShell lang={LANG}>
      <ProjectDetailView campaign={campaign} lang={LANG} project={found.project} />
      {/* GP-07.2 — BreadcrumbList only. Nothing here asserts a rating, a review or
          a price, because this system holds none. */}
      <BreadcrumbStructuredData trail={detailTrail(LANG, 'projects', found.project.title, slug)} />
    </PageShell>
  );
}
