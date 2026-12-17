import Link from 'next/link';
import { headers } from 'next/headers';
import { permanentRedirect, redirect } from 'next/navigation';
import { noteRedirectHit, resolveRedirect } from '@/lib/seo/redirects';
import { getDict } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * GP-07.2 — the 404 boundary, and where the redirect registry is applied.
 *
 * A request reaches here only after Next has failed to match a route, which is exactly the
 * point at which a moved URL should be considered. Resolving redirects here rather than in
 * the proxy has three properties worth stating:
 *
 *   * a normal request pays nothing — only a miss does the lookup, and it is one indexed
 *     primary-key read;
 *   * a redirect can never shadow a real page, because a real page never gets here;
 *   * the admin panel, the API and asset routes are unreachable by a redirect even if
 *     someone writes one, which migration 0010's reserved-prefix constraint also refuses.
 *
 * The hit counter is updated before redirecting and its failure is swallowed: a counter is
 * not worth turning a redirect into an error page for.
 *
 * Next's `redirect()` sends 307 and `permanentRedirect()` sends 308 — the method-preserving
 * equivalents of 302 and 301, and what a crawler reads as temporary and permanent. The
 * registry stores whichever of the four the owner chose; the admin screen explains the
 * mapping rather than implying a literal 301 leaves this server.
 */
export default async function NotFound() {
  const path = (await headers()).get('x-pathname') ?? '';
  if (path) {
    const match = await resolveRedirect(path);
    if (match) {
      await noteRedirectHit(match.id);
      if (match.permanent) permanentRedirect(match.destination);
      redirect(match.destination);
    }
  }

  // English copy: the 404 boundary is shared by both language trees and by the admin
  // panel, and there is no reliable language to read from a path that matched nothing.
  const t = getDict('en');

  return (
    <main className="shell flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="text-muted text-[0.86rem] font-semibold tracking-[0.18em] uppercase">404</p>
      <h1 className="font-display text-heading mt-3 text-[2rem] leading-tight font-semibold">Page not found</h1>
      <p className="text-muted mt-3 max-w-[40ch] text-[0.95rem] leading-relaxed">
        The address does not match a page on this site. It may have been moved, or the link may be incomplete.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link href="/" className="btn-primary">
          {t.business.pages.home}
        </Link>
        <Link href="/en" className="text-muted hover:text-heading text-[0.9rem] underline">
          English
        </Link>
      </div>
    </main>
  );
}
