import type { Metadata } from 'next';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ProductsCollection } from '@/components/site/public/Collections';
import { getPublishedProducts } from '@/lib/cms/resolve';
import { getDict } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

const LANG = 'en' as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = getDict(LANG);
  return cmsMetadata({
    lang: LANG,
    path: '/products',
    fallbackTitle: t.business.products.title,
    fallbackDescription: t.business.products.lead,
  });
}

export default async function Page() {
  const items = await getPublishedProducts(LANG);
  return (
    <PageShell lang={LANG}>
      <ProductsCollection lang={LANG} products={items} />
    </PageShell>
  );
}
