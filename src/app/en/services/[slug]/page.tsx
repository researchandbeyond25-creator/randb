import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ServiceDetail } from '@/components/site/public/Details';
import { getPublishedService } from '@/lib/cms/resolve';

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

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = await getPublishedService(slug, LANG);
  if (!service) notFound();
  return (
    <PageShell lang={LANG}>
      <ServiceDetail lang={LANG} service={service} />
    </PageShell>
  );
}
