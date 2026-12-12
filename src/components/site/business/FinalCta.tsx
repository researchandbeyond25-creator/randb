import type { Lang } from '@/lib/i18n';
import type { FinalCtaContent } from '@/lib/content/types';
import { CtaRow } from './primitives';
import { sectionClass, shellClass, type SectionPresentation } from '../presentation';

/**
 * GP-02B — the closing business CTA.
 *
 * A single decisive band between the consultation form and the footer. It renders only
 * when the owner has configured it, and only its CTAs that have a real destination.
 */
export default function FinalCta({
  lang,
  content,
  presentation,
}: {
  lang: Lang;
  content: FinalCtaContent | null;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  if (!content?.title) return null;
  const usable = content.ctas.filter((c) => c.href && c.label);

  return (
    <section
      id="final-cta"
      aria-labelledby="final-cta-heading"
      className={sectionClass(presentation, 'dark-band')}
      lang={lang}
    >
      <div aria-hidden className="aurora -right-24 -top-32 h-[26rem] w-[26rem] bg-brand-violet !opacity-40" />
      <div className={shellClass(presentation, 'relative')}>
        <div className="grid items-center gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div data-reveal>
            <h2 id="final-cta-heading" className="band-text font-display text-step-2xl font-bold">
              {content.title}
            </h2>
            {content.lead ? <p className="band-muted mt-3 max-w-xl leading-relaxed">{content.lead}</p> : null}
          </div>
          {usable.length > 0 ? (
            <div data-reveal style={{ '--d': '120ms' } as React.CSSProperties} className="lg:justify-self-end">
              <CtaRow ctas={usable} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
