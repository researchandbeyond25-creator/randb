import { getDict, type Lang } from '@/lib/i18n';
import type { CaseStudy } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';
import { CtaLink, FactGrid, MediaFrame, Pill } from './primitives';

/**
 * GP-02B — case studies as evidence-based business storytelling.
 *
 * A case study either narrates an existing project (`projectId` set) or stands alone
 * as independent research. Either way it is presented as problem → methodology →
 * solution → outcome, so the reader sees the reasoning and not just the result.
 *
 * Outcome figures carry their own verification note, so an unevidenced number is never
 * shown as a measured one.
 */
export default function CaseStudies({
  lang,
  caseStudies,
  hrefFor,
  presentation,
}: {
  lang: Lang;
  caseStudies: CaseStudy[];
  /** Supplied only once case-study detail routes exist. Omitted, no "read more" link appears. */
  hrefFor?: (study: CaseStudy) => string;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.caseStudies;
  if (caseStudies.length === 0) return null;

  return (
    <section id="case-studies" aria-labelledby="case-studies-heading" className={sectionClass(presentation, 'band-canvas')}>
      <div className={shellClass(presentation)}>
        <SectionHeading id="case-studies-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div className="mt-12 space-y-6">
          {caseStudies.map((study, i) => (
            <article
              key={study.id}
              data-reveal
              style={{ '--d': `${i * 100}ms` } as React.CSSProperties}
              className="card overflow-hidden"
            >
              <div className={`grid ${study.cover ? 'lg:grid-cols-[0.8fr_1.2fr]' : ''}`}>
                {study.cover ? (
                  <MediaFrame
                    media={study.cover}
                    stretch
                    className="!rounded-none !border-0"
                    sizes="(min-width: 1024px) 38vw, 100vw"
                  />
                ) : null}

                <div className="p-7 sm:p-9">
                  {study.projectId !== null ? <Pill tone="accent">{t.kicker}</Pill> : null}
                  <h3 className="text-heading mt-4 font-display text-step-xl font-bold">{study.title}</h3>

                  <dl className="mt-6 space-y-5">
                    {([
                      [t.problem, study.problem],
                      [t.methodology, study.methodology],
                      [t.solution, study.solution],
                      [t.implementation, study.implementation],
                    ] as const)
                      .filter(([, body]) => Boolean(body))
                      .map(([label, body]) => (
                        <div key={label}>
                          <dt className="text-signal text-[0.8rem] font-semibold uppercase tracking-wide">{label}</dt>
                          <dd className="text-muted mt-1.5 text-step-sm leading-relaxed">{body}</dd>
                        </div>
                      ))}
                  </dl>

                  {study.outcomes.length > 0 ? (
                    <div className="mt-7">
                      <h4 className="text-heading text-step-sm font-semibold uppercase tracking-wide">{t.outcomes}</h4>
                      <div className="mt-3">
                        <FactGrid
                          facts={study.outcomes}
                          verified={study.outcomesVerified}
                          verifiedNote={t.outcomesVerified}
                          unverifiedNote={t.outcomesUnverified}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-7 flex flex-wrap gap-4">
                    {hrefFor ? (
                      <CtaLink
                        cta={{ intent: 'explore-service', label: t.readMore, href: hrefFor(study), variant: 'link' }}
                      />
                    ) : null}
                    <CtaLink
                      cta={{
                        intent: 'discuss-project',
                        label: getDict(lang).business.projects.similar,
                        href: '#inquiry',
                        variant: 'link',
                      }}
                    />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
