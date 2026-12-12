import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageShell, { cmsMetadata } from '@/components/site/public/PageShell';
import { ProjectDetailView } from '@/components/site/public/Details';
import { getPublishedProject } from '@/lib/cms/resolve';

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

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getPublishedProject(slug, LANG);
  if (!found) notFound();
  return (
    <PageShell lang={LANG}>
      <ProjectDetailView lang={LANG} project={found.project} />
    </PageShell>
  );
}
