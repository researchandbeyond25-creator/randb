import { notFound } from 'next/navigation';
import RootLayout from '@/components/RootLayout';
import { requireAdmin } from '@/lib/auth';
import type { Lang } from '@/lib/i18n';

export const metadata = {
  title: 'Draft preview — Research & Beyond',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/**
 * GP-04 — the authenticated draft preview's document root.
 *
 * It needs its own root rather than living under /admin because the preview must render
 * the real page, in the real language, with `<html lang>` set correctly — the admin's
 * root is always English, and a Bangla preview inside it would mis-declare the document
 * language and change how a screen reader pronounces every word on the page.
 *
 * `requireAdmin` runs here, so every route beneath it is behind the session. There is
 * no token, no shareable preview link and no unauthenticated path to a draft: an
 * anonymous request is redirected to the login screen exactly as the panel is.
 */
export default async function PreviewLayout(props: LayoutProps<'/preview/[lang]'>) {
  await requireAdmin();
  const { lang } = await props.params;
  if (lang !== 'bn' && lang !== 'en') notFound();

  return <RootLayout lang={lang as Lang}>{props.children}</RootLayout>;
}
