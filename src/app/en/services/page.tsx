import type { Metadata } from 'next';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ServicesCollection } from '@/components/site/public/Collections';
import { getPublishedServices } from '@/lib/cms/resolve';
import { getDict } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

const LANG = 'en' as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = getDict(LANG);
  return cmsMetadata({
    lang: LANG,
    path: '/services',
    fallbackTitle: t.business.pages.services.title,
    fallbackDescription: t.business.pages.services.lead,
  });
}

export default async function Page() {
  const items = await getPublishedServices(LANG);
  return (
    <PageShell lang={LANG}>
      <ServicesCollection lang={LANG} services={items} />
    </PageShell>
  );
}
