import { IconGeneral, IconResearch, IconTeam } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { Industry } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { gridColumns, heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';
import { CheckList } from './primitives';

/**
 * GP-02B — industries and customer solutions.
 *
 * Fully configurable: the audiences (students, researchers, businesses, startups,
 * institutions, research organizations) are owner-authored records, not a hard-coded
 * list, so the owner can add or retire one without a code change.
 */
const FALLBACK_ICON: Record<string, typeof IconTeam> = {
  team: IconTeam,
  research: IconResearch,
  general: IconGeneral,
};

export default function Industries({
  lang,
  industries,
  presentation,
}: {
  lang: Lang;
  industries: Industry[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.industries;
  if (industries.length === 0) return null;

  return (
    <section id="industries" aria-labelledby="industries-heading" className={sectionClass(presentation, 'band-paper')}>
      <div aria-hidden className="pattern-wash" />
      <div className={shellClass(presentation, 'relative')}>
        <SectionHeading id="industries-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <ul className={`mt-12 grid gap-6 ${gridColumns(presentation, 'sm:grid-cols-2 lg:grid-cols-3')}`}>
          {industries.map((industry, i) => {
            const Icon = FALLBACK_ICON[industry.icon] ?? IconGeneral;
            return (
              <li key={industry.id} data-reveal style={{ '--d': `${i * 90}ms` } as React.CSSProperties}>
                <article className="card lift flex h-full flex-col p-6 sm:p-7">
                  <span
                    aria-hidden
                    className="bg-accent-soft text-signal flex h-11 w-11 items-center justify-center rounded-xl"
                  >
                    <Icon size={20} />
                  </span>
                  <h3 className="text-heading mt-5 font-display text-step-lg font-semibold">{industry.name}</h3>
                  <p className="text-muted mt-2 text-step-sm leading-relaxed">{industry.summary}</p>

                  {industry.needs.length > 0 ? (
                    <>
                      <h4 className="text-muted mt-5 text-[0.78rem] font-semibold uppercase tracking-wide">
                        {t.needs}
                      </h4>
                      <CheckList items={industry.needs} className="mt-2.5" />
                    </>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
