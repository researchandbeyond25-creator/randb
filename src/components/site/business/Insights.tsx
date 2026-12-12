import { getDict, type Lang } from '@/lib/i18n';
import { localizeDigits } from '@/lib/format';
import type { Insight } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';
import { CtaLink, MediaFrame, Pill } from './primitives';

/**
 * GP-02B — knowledge and insights.
 *
 * Card, category and featured-resource layouts for articles. Publishing itself is a
 * later approved task; this section renders whatever published articles exist and
 * disappears entirely when there are none, so no "coming soon" blog stub ever ships.
 */
export default function Insights({
  lang,
  insights,
  viewAllHref,
  presentation,
}: {
  lang: Lang;
  insights: Insight[];
  viewAllHref?: string;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.insights;
  if (insights.length === 0) return null;

  const [lead, ...rest] = insights;

  return (
    <section id="insights" aria-labelledby="insights-heading" className={sectionClass(presentation, 'band-paper')}>
      <div className={shellClass(presentation)}>
        <SectionHeading id="insights-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div className="mt-12 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <article data-reveal className="card lift flex flex-col overflow-hidden">
            {lead.cover ? (
              <MediaFrame media={lead.cover} ratio="16 / 9" className="!rounded-none !border-0 !border-b" sizes="(min-width: 1024px) 55vw, 100vw" />
            ) : null}
            <div className="flex flex-1 flex-col p-7">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="accent">{lead.category}</Pill>
                {lead.published_on ? <Pill>{lead.published_on}</Pill> : null}
                {lead.reading_minutes ? (
                  <Pill>{`${localizeDigits(String(lead.reading_minutes), lang)} ${t.minutes}`}</Pill>
                ) : null}
              </div>
              <h3 className="text-heading mt-4 font-display text-step-xl font-bold">{lead.title}</h3>
              <p className="text-muted mt-3 leading-relaxed">{lead.excerpt}</p>
              <CtaLink
                cta={{ intent: 'explore-service', label: t.readMore, href: lead.href, variant: 'link' }}
                className="mt-auto pt-6"
              />
            </div>
          </article>

          {rest.length > 0 ? (
            <ul className="grid gap-4 content-start">
              {rest.slice(0, 4).map((insight, i) => (
                <li key={insight.id} data-reveal style={{ '--d': `${(i + 1) * 90}ms` } as React.CSSProperties}>
                  <article className="card lift flex gap-4 p-5">
                    {insight.cover ? (
                      <MediaFrame media={insight.cover} ratio="1 / 1" className="w-24 shrink-0" sizes="96px" />
                    ) : null}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill>{insight.category}</Pill>
                        {insight.reading_minutes ? (
                          <span className="text-muted text-[0.78rem]">
                            {localizeDigits(String(insight.reading_minutes), lang)} {t.minutes}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-heading mt-2 font-display text-step-sm font-semibold leading-snug">
                        <a href={insight.href} className="hover:text-signal">
                          {insight.title}
                        </a>
                      </h3>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {viewAllHref ? (
          <div className="mt-10">
            <a href={viewAllHref} className="btn-secondary">
              {t.viewAll}
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}
