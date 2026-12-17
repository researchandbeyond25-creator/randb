import type { Metadata } from 'next';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { CaseStudiesCollection } from '@/components/site/public/Collections';
import { getPublishedCaseStudies } from '@/lib/cms/resolve';
import { getDict } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

const LANG = 'en' as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = getDict(LANG);
  return cmsMetadata({
    lang: LANG,
    path: '/case-studies',
    fallbackTitle: t.business.caseStudies.title,
    fallbackDescription: t.business.caseStudies.lead,
  });
}

export default async function Page() {
  const items = await getPublishedCaseStudies(LANG);
  return (
    <PageShell lang={LANG}>
      <CaseStudiesCollection lang={LANG} caseStudies={items} />
    </PageShell>
  );
}
