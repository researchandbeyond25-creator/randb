import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ServiceDetail } from '@/components/site/public/Details';
import { getPublishedService } from '@/lib/cms/resolve';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { ServiceStructuredData, detailTrail } from '@/components/site/StructuredData';

export const dynamic = 'force-dynamic';

const LANG = 'en' as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const service = await getPublishedService(slug, LANG);
  if (!service) return { title: 'Research & Beyond', robots: { index: false } };
  return cmsMetadata({
    lang: LANG,
    path: `/services/${slug}`,
    fallbackTitle: service.title,
    fallbackDescription: service.summary,
    seo: service.seo,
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
  const service = await getPublishedService(slug, LANG);
  if (!service) notFound();
  return (
    <PageShell lang={LANG}>
      <ServiceDetail campaign={campaign} lang={LANG} service={service} />
      {/* GP-07.2 — Service and BreadcrumbList for this page. No offer, price or
          rating: the "from" figure is a starting point for a quotation. */}
      <ServiceStructuredData
        lang={LANG}
        name={service.title}
        description={service.summary || undefined}
        path={`/services/${slug}`}
        imagePath={service.cover?.url.startsWith('/') ? service.cover.url : null}
        trail={detailTrail(LANG, 'services', service.title, slug)}
      />
    </PageShell>
  );
}
