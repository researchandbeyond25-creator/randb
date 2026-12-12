import LandingPage from '@/components/site/LandingPage';
import type { Lang } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * GP-04 — the homepage as publishing it would produce it.
 *
 * `mode="draft"` is the only place in the codebase that reads live content columns for
 * rendering. Everything a visitor can reach goes through the published snapshots, so
 * this route is the whole of the draft-reading surface and it sits behind the admin
 * session enforced by the layout above.
 */
export default async function DraftPreviewPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <LandingPage lang={lang as Lang} campaign="" mode="draft" />;
}
