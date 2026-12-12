import { IconCheck } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { LandingStat } from '@/lib/types';
import CountUp from './CountUp';
import SectionHeading from './SectionHeading';
import { heading, sectionBandClass, shellPaddedClass, type SectionPresentation } from './presentation';

/**
 * GP-02A composition.
 *
 * Before: a heading, a paragraph and a bulleted list in the left column, with stats (when
 * published) stacked in the right. With stats unpublished the section was a column of
 * plain text against empty space — the "generic text-only presentation" the owner flagged.
 *
 * Now: the capability points are the structure, not a list. Each is a numbered panel in a
 * responsive grid, so the section reads as a stated set of commitments. The narrative sits
 * in a held measure beside the masthead, and stats — when the owner publishes them — form
 * a horizontal strip rather than a lonely sidebar.
 *
 * No credential, statistic or client is invented; stats render only from settings.
 */
export default function About({
  lang,
  aboutText,
  stats,
  children,
  presentation,
}: {
  lang: Lang;
  aboutText: string;
  stats: LandingStat[];
  /** GP-02B: the team grid is slotted in here, so About stays one band. */
  children?: React.ReactNode;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).about;

  return (
    <section id="about" aria-labelledby="about-heading" className={sectionBandClass(presentation, 'band-canvas', 'has-pattern')}>
      <div aria-hidden className="pattern-wash" />
      <div aria-hidden className="pattern-dots" />

      <div className={shellPaddedClass(presentation)}>
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <SectionHeading id="about-heading" {...heading(presentation, { kicker: t.kicker, title: t.title })} />
          {aboutText && (
            <p
              data-reveal
              className="text-ink max-w-[62ch] whitespace-pre-line text-step-md leading-relaxed lg:pb-1"
            >
              {aboutText}
            </p>
          )}
        </div>

        {/* Stats strip — horizontal, and only when the owner has published them. */}
        {stats.length > 0 && (
          <ul className="border-line mt-12 grid gap-px overflow-hidden rounded-2xl border sm:grid-cols-3">
            {stats.map((stat, i) => (
              <li
                key={stat.label}
                data-reveal
                style={{ '--d': `${i * 110}ms` } as React.CSSProperties}
                className="bg-surface relative p-6 sm:p-7"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-brand-cyan via-brand-blue to-brand-violet"
                />
                <p className="text-brand-gradient font-display text-[2.6rem] font-bold leading-none">
                  <CountUp value={stat.value} lang={lang} />
                </p>
                <p className="text-muted mt-2.5 text-step-sm">{stat.label}</p>
              </li>
            ))}
          </ul>
        )}

        {/* Capability panels — the list is now the composition. */}
        <h3 data-reveal className="text-heading mt-14 font-display text-step-lg font-semibold">
          {t.qualityTitle}
        </h3>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {t.quality.map((point, i) => (
            <li
              key={point}
              data-reveal
              style={{ '--d': `${i * 110}ms` } as React.CSSProperties}
              className="card lift flex h-full flex-col p-6"
            >
              <div className="flex items-center gap-3">
                <span className="bg-brand-orange text-navy-950 flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
                  <IconCheck size={15} strokeWidth={3} />
                </span>
                <span aria-hidden className="text-subtle font-display text-step-xs font-bold tabular-nums">
                  0{i + 1}
                </span>
              </div>
              <p className="text-ink mt-4 text-step-sm leading-relaxed">{point}</p>
            </li>
          ))}
        </ul>

        {children}
      </div>
    </section>
  );
}
