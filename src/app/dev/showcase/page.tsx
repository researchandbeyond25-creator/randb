import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LandingView from '@/components/site/LandingView';
import { getLandingData } from '@/lib/data';
import { showcaseContent, type ShowcaseState } from '@/lib/fixtures/showcase';
import { isLang, type Lang } from '@/lib/i18n';

/**
 * GP-02B — the isolated showcase preview.
 *
 * Purpose: let the owner review the proposed product, project, case-study and other
 * business sections before the CMS that will feed them exists.
 *
 * Four separate guards keep the synthetic content off the production website:
 *
 *   1. `notFound()` when NODE_ENV is production — the route does not exist there.
 *   2. `robots: noindex, nofollow` on the page metadata.
 *   3. The route is absent from `sitemap.ts`, so it is never advertised.
 *   4. `/dev` is disallowed in `robots.txt`.
 *
 * The preview renders through the same `LandingView` and the same section registry as
 * the real homepage. There is no parallel rendering path, so what the owner approves
 * here is what the CMS will drive later — only the data differs.
 */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Showcase preview (development only) — Research & Beyond',
  robots: { index: false, follow: false, nocache: true },
};

const STATES: ShowcaseState[] = ['populated', 'single', 'empty'];

function isState(value: unknown): value is ShowcaseState {
  return typeof value === 'string' && (STATES as string[]).includes(value);
}

export default async function ShowcasePreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Guard 1: the route simply does not exist in a production build.
  if (process.env.NODE_ENV === 'production') notFound();

  const params = await searchParams;
  const langParam = Array.isArray(params.lang) ? params.lang[0] : params.lang;
  const stateParam = Array.isArray(params.state) ? params.state[0] : params.state;

  const lang: Lang = isLang(langParam) ? langParam : 'en';
  const state: ShowcaseState = isState(stateParam) ? stateParam : 'populated';

  // Real settings and services, so the preview shows the actual site chrome; only the
  // new business sections are synthetic.
  const data = await getLandingData(lang);
  const business = showcaseContent(lang, state);

  return (
    <>
      <PreviewBanner lang={lang} state={state} />
      <LandingView lang={lang} data={data} campaign="" business={business} />
    </>
  );
}

/** A banner that cannot be missed, so no screenshot of this page is mistaken for the real site. */
function PreviewBanner({ lang, state }: { lang: Lang; state: ShowcaseState }) {
  const link = (l: Lang, s: ShowcaseState) => `/dev/showcase?lang=${l}&state=${s}`;

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 80,
        background: 'repeating-linear-gradient(135deg,#7a2007 0 14px,#9a2d0b 14px 28px)',
        color: '#fff',
        padding: '0.65rem 1rem',
        fontSize: '0.82rem',
        lineHeight: 1.45,
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <strong style={{ letterSpacing: '0.06em' }}>DEVELOPMENT PREVIEW — SYNTHETIC CONTENT</strong>{' '}
      Every product, project, case study, team member and figure below is invented sample data for
      layout review. Nothing here is a real client, engagement or result. This route returns 404 in
      production and is excluded from indexing.
      <span style={{ display: 'block', marginTop: '0.4rem' }}>
        {(['en', 'bn'] as Lang[]).map((l) => (
          <a
            key={l}
            href={link(l, state)}
            style={{ color: '#fff', marginRight: '0.75rem', fontWeight: lang === l ? 700 : 400 }}
          >
            {l.toUpperCase()}
          </a>
        ))}
        <span style={{ opacity: 0.6 }}>|</span>{' '}
        {STATES.map((s) => (
          <a
            key={s}
            href={link(lang, s)}
            style={{ color: '#fff', marginLeft: '0.75rem', fontWeight: state === s ? 700 : 400 }}
          >
            {s}
          </a>
        ))}
      </span>
    </div>
  );
}
