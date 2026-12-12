import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ProductDetail } from '@/components/site/public/Details';
import { getPublishedProduct } from '@/lib/cms/resolve';

export const dynamic = 'force-dynamic';

const LANG = 'bn' as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublishedProduct(slug, LANG);
  if (!found) return { title: 'Research & Beyond', robots: { index: false } };
  return cmsMetadata({
    lang: LANG,
    path: `/products/${slug}`,
    fallbackTitle: found.product.name,
    fallbackDescription: found.product.tagline || found.product.description,
    seo: found.seo,
  });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getPublishedProduct(slug, LANG);
  // Unpublished means not found, not forbidden: a draft's address must look exactly
  // like an address that was never used.
  if (!found) notFound();
  return (
    <PageShell lang={LANG}>
      <ProductDetail lang={LANG} product={found.product} />
    </PageShell>
  );
}
