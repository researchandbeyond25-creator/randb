import { IconArrowRight, IconClock, IconShield, IconTeam } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { Cta } from '@/lib/content/types';
import ShapFigure from './ShapFigure';
import Tilt from './Tilt';

/**
 * GP-04 — what the Hero Manager can change.
 *
 * Only these five things. The composition, the figure, the assurance index and the
 * decoration are the approved design and are not editable, so the owner cannot
 * accidentally produce a hero that no longer matches the rest of the site. Any field
 * left empty falls back to the built-in wording.
 */
export type HeroContent = {
  strapline: string;
  headline: string;
  description: string;
  primaryCta: Cta | null;
  secondaryCta: Cta | null;
};

const ASSURANCE_ICONS = [IconTeam, IconShield, IconClock];

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as React.CSSProperties;

/**
 * GP-02A composition.
 *
 * Before: a symmetric two-column grid (copy | figure) with three assurance cards floating
 * beneath on a negative margin. That read as a generic SaaS hero, and the cards were
 * orphaned on a strip between two different surfaces.
 *
 * Now: an asymmetric editorial layout. A rule-and-kicker masthead opens the section, the
 * headline runs at display scale against a held measure, and the assurance points are
 * folded INTO the band as a bordered three-column index under a full-width rule — the way
 * a journal states its scope. The figure is offset and captioned as an exhibit rather
 * than presented as a product screenshot.
 *
 * No metric, credential or claim is introduced; all copy comes from i18n and settings.
 */
export default function Hero({
  lang,
  responseTime,
  content,
}: {
  lang: Lang;
  responseTime: string;
  /** Published hero content. Omitted, the built-in positioning copy is used. */
  content?: HeroContent | null;
}) {
  const t = getDict(lang);
  const headline = content?.headline.trim();
  const strapline = content?.strapline.trim();
  const description = content?.description.trim();
  const primary = content?.primaryCta?.href ? content.primaryCta : null;
  const secondary = content?.secondaryCta?.href ? content.secondaryCta : null;

  return (
    <section id="top" className="dark-band">
      <div aria-hidden className="grid-lines" />
      <div aria-hidden className="aurora -left-40 -top-40 h-[30rem] w-[30rem] bg-brand-blue" />
      <div
        aria-hidden
        className="aurora -right-32 top-10 h-[26rem] w-[26rem] bg-brand-violet"
        style={{ animationDelay: '-6s' }}
      />
      <div
        aria-hidden
        className="aurora bottom-[-10rem] left-1/3 h-[18rem] w-[18rem] bg-brand-cyan !opacity-25"
        style={{ animationDelay: '-11s' }}
      />

      <div className="shell pt-28 lg:pt-32">
        {/* Masthead rule: kicker line above the headline, set like a journal header. */}
        <div className="hero-rise band-line flex flex-wrap items-center gap-x-5 gap-y-3 border-b pb-5">
          <span aria-hidden className="fan">
            <i />
            <i />
            <i />
          </span>
          <span className="band-text font-display text-step-sm font-bold uppercase tracking-[0.2em]">
            Research &amp; Beyond
          </span>
          {responseTime && (
            <p className="band-chip band-text ml-auto inline-flex items-center gap-2.5 rounded-full px-4 py-1.5 text-step-xs">
              <span className="ping relative block h-2 w-2 rounded-full bg-[#15803d] text-[#15803d] dark:bg-[#3ddc84] dark:text-[#3ddc84]" />
              {t.hero.pill(responseTime)}
            </p>
          )}
        </div>

        {/* GP-02B: the headline now runs the full container above the grid rather than
            inside the narrow copy column. Confined to that column it broke across five
            ragged lines on desktop — the balance problem the GP-02A review flagged. Given
            the full measure it sets in two, and the figure sits beside the supporting
            copy where it belongs. */}
        <h1
          className="hero-rise band-text mt-12 max-w-[22ch] text-step-3xl font-bold [text-wrap:balance] sm:max-w-[26ch] lg:mt-14 lg:max-w-[34ch]"
          style={delay(90)}
        >
          {headline ? (
            // An owner-written headline is one sentence, so it is not split across the
            // two-tone treatment the built-in headline uses — splitting it would cut it
            // at an arbitrary word.
            <span className="text-hero-gradient block pb-1">{headline}</span>
          ) : (
            <>
              {t.hero.titleA}
              <span className="text-hero-gradient mt-1 block pb-1">{t.hero.titleB}</span>
            </>
          )}
        </h1>

        {/* The approved brand tagline, set as a standing strapline under the headline. */}
        <p
          className="hero-rise band-line band-text mt-7 max-w-[56ch] border-l-2 pl-4 text-step-md font-medium leading-snug"
          style={delay(140)}
        >
          {strapline || t.hero.tagline}
        </p>

        <div className="grid gap-x-12 gap-y-14 pt-12 lg:grid-cols-[1.02fr_0.98fr] lg:items-start lg:pt-14">
          <div>
            {/* Measure held to ~58ch. Display copy set to the full column width is the
                single most common reason a hero reads as unedited. */}
            <p className="hero-rise band-muted max-w-[58ch] text-step-md leading-relaxed" style={delay(180)}>
              {description || t.hero.lead}
            </p>

            <div className="hero-rise mt-9 flex flex-col gap-3 sm:flex-row" style={delay(270)}>
              <a href={primary?.href ?? '#inquiry'} className="btn-primary">
                {primary?.label || t.hero.primaryCta}
                <IconArrowRight size={18} className="btn-arrow" />
              </a>
              <a href={secondary?.href ?? '#services'} className="btn-ghost-band">
                {secondary?.label || t.hero.secondaryCta}
              </a>
            </div>
          </div>

          {/* The figure is an exhibit: offset, labelled, allowed to break the grid. */}
          <figure className="hero-pop relative lg:-mt-4" style={delay(200)}>
            <div
              aria-hidden
              className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-cyan/25 via-brand-blue/20 to-brand-violet/30 blur-2xl"
            />
            <Tilt className="relative">
              <div className="overflow-hidden rounded-[18px]" style={{ boxShadow: 'var(--rb-band-shadow)' }}>
                <ShapFigure label={t.hero.figureLabel} />
              </div>

              <div
                aria-hidden
                className="band-chip float absolute -bottom-7 -left-3 hidden rounded-xl px-3.5 py-2.5 backdrop-blur sm:block lg:-left-8"
              >
                <span className="flex items-end gap-1" style={{ height: '1.6rem' }}>
                  {[45, 70, 55, 100].map((h, i) => (
                    <span
                      key={i}
                      className="block w-1.5 rounded-sm bg-gradient-to-t from-brand-blue to-brand-cyan"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </span>
                <span className="band-text mt-1.5 block font-display text-step-xs font-semibold">Regression</span>
              </div>

              <div
                aria-hidden
                className="band-chip band-text float absolute -top-4 right-4 rounded-full px-3.5 py-1.5 font-display text-step-xs font-semibold backdrop-blur lg:-right-5"
                style={delay(-2000)}
              >
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-brand-orange align-middle" />
                SHAP values
              </div>

              <div
                aria-hidden
                className="band-chip band-text float absolute -right-3 top-[40%] hidden rounded-xl px-3.5 py-2 font-display text-step-sm font-semibold backdrop-blur sm:block lg:-right-9"
                style={delay(-4000)}
              >
                p <span className="text-brand-sky">&lt;</span> 0.05
              </div>
            </Tilt>
            <figcaption className="band-muted mt-10 text-step-xs sm:pl-28 lg:pl-24">
              {t.hero.figureCaption}
            </figcaption>
          </figure>
        </div>

        {/* Assurance index. Was three floating cards on a negative margin between two
            surfaces; now a bordered index inside the band. */}
        <ul className="band-line mt-16 grid border-t sm:grid-cols-3 lg:mt-20">
          {t.assurances.map((item, i) => {
            const Icon = ASSURANCE_ICONS[i];
            return (
              <li
                key={item.title}
                data-reveal
                style={delay(120 + i * 110)}
                className={`group py-8 sm:px-7 sm:first:pl-0 sm:last:pr-0 ${
                  i > 0 ? 'band-line border-t sm:border-l sm:border-t-0' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-cyan via-brand-sky to-brand-blue text-white transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110">
                    <Icon size={20} />
                  </span>
                  <span aria-hidden className="band-muted font-display text-step-xs font-bold tabular-nums">
                    0{i + 1}
                  </span>
                </div>
                <h2 className="band-text mt-4 font-display text-step-lg font-semibold">{item.title}</h2>
                <p className="band-muted mt-2 max-w-[42ch] text-step-sm leading-relaxed">{item.text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
