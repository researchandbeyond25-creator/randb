import { localizeDigits } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import type { ProcessStep } from '@/lib/content/types';
import SectionHeading from './SectionHeading';
import { heading, sectionBandClass, shellPaddedClass, type SectionPresentation } from './presentation';

/**
 * GP-02A composition.
 *
 * Before: four equal columns under one horizontal rule, with the step number rendered as
 * a large gradient numeral above each title. At <lg the rule vanished entirely and the
 * steps became an undifferentiated two-column grid, so the "progression" was only legible
 * on a wide desktop.
 *
 * Now: a true progression in both directions. On desktop each step is a panel on a
 * connected rail, with the connector drawn between panels and the active node seated on
 * the rail. Below lg it becomes a vertical timeline with a continuous spine and numbered
 * nodes, which is how a sequence should read on a phone.
 *
 * GP-04A FIX-04: the steps are owner content, not compiled copy.
 *
 * They used to come from the dictionary, which made this the only homepage section that
 * needed a developer and a deployment to reword — and it is the section a prospect reads
 * just before deciding whether to enquire. They are now `process_steps` records with the
 * same draft/publish lifecycle as everything else, and the number on each step is its
 * position in the list rather than a stored value, so reordering renumbers them.
 *
 * The layout follows the count instead of assuming four, so there is no step count the
 * owner can choose that breaks it. Up to four steps share one desktop rail, which is
 * what the rail is for. Beyond that the steps wrap into three columns, and a straight
 * rail across two rows would draw a connection that is not there, so it is dropped and
 * the vertical spine carries the sequence instead. One step renders as a single panel.
 */

const COLUMN_CLASS: Record<number, string> = {
  1: 'lg:grid-cols-1',
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
};

export default function Process({
  lang,
  steps,
  presentation,
}: {
  lang: Lang;
  /** Published process steps, in order. */
  steps: ProcessStep[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).process;

  if (steps.length === 0) return null;

  // Beyond four the row wraps, so the single-row rail no longer describes the layout.
  const singleRow = steps.length <= 4;
  const columns = COLUMN_CLASS[steps.length] ?? 'lg:grid-cols-3';

  return (
    <section id="process" aria-labelledby="process-heading" className={sectionBandClass(presentation, 'dark-band')}>
      <div aria-hidden className="grid-lines" />
      <div aria-hidden className="aurora -bottom-48 -right-24 h-[24rem] w-[24rem] bg-brand-violet" />

      <div className={shellPaddedClass(presentation)}>
        <SectionHeading id="process-heading" onDark {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div data-reveal="none" className="relative mt-14 lg:mt-16">
          {/* Desktop rail: drawn once behind a single row of nodes. */}
          {singleRow ? (
            <span
              aria-hidden
              className="draw-line absolute left-0 right-0 top-[11px] hidden h-px bg-gradient-to-r from-brand-cyan via-brand-sky to-brand-violet lg:block"
            />
          ) : null}
          {/* Mobile spine: continuous vertical line through the numbered nodes. */}
          <span
            aria-hidden
            className={`band-line absolute bottom-6 left-[11px] top-3 w-px border-l ${singleRow ? 'lg:hidden' : ''}`}
          />

          <ol className={`relative grid gap-x-8 gap-y-9 ${columns} ${singleRow ? 'lg:gap-y-0' : 'lg:gap-y-12'}`}>
            {steps.map((step, i) => (
              <li
                key={step.id || step.title}
                data-reveal
                style={{ '--d': `${i * 150}ms` } as React.CSSProperties}
                className="relative flex flex-col pl-10 lg:pl-0"
              >
                {/* Node: seated on the mobile spine, and on the desktop rail. */}
                <span
                  aria-hidden
                  className={`absolute left-0 top-1 block h-[23px] w-[23px] rounded-full border-2 border-brand-cyan ${
                    singleRow ? 'lg:relative lg:top-0 lg:h-[23px] lg:w-[23px]' : ''
                  }`}
                  style={{ background: 'var(--rb-band-node, #050c26)' }}
                >
                  <span className="absolute inset-[5px] rounded-full bg-brand-cyan" />
                </span>

                <div
                  className={`band-chip mt-0 flex-1 rounded-2xl p-5 lg:p-6 ${singleRow ? 'lg:mt-7' : 'lg:ml-10'}`}
                >
                  <span
                    aria-hidden
                    className="text-hero-gradient block font-display text-[2.4rem] font-bold leading-none lg:text-[2.75rem]"
                  >
                    {localizeDigits(`0${i + 1}`, lang)}
                  </span>
                  <h3 className="band-text mt-3 font-display text-step-lg font-semibold">{step.title}</h3>
                  {step.text ? (
                    <p className="band-muted mt-2 text-step-sm leading-relaxed">{step.text}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
