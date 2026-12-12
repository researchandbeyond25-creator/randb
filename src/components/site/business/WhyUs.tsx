import { IconCheck, IconClock, IconGeneral, IconShield, IconTeam } from '@/components/icons';
import { localizeDigits } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import type { WhyUsPoint } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { gridColumns, heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';

/**
 * GP-02B — "Why Research & Beyond".
 *
 * Differentiators the owner authors. Nothing here is a statistic, award or client
 * count: this section states how the team works, which needs no external evidence.
 */
const ICONS: Record<string, typeof IconShield> = {
  shield: IconShield,
  clock: IconClock,
  team: IconTeam,
  check: IconCheck,
  general: IconGeneral,
};

export default function WhyUs({
  lang,
  points,
  presentation,
}: {
  lang: Lang;
  points: WhyUsPoint[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.whyUs;
  if (points.length === 0) return null;

  return (
    <section id="why-us" aria-labelledby="why-us-heading" className={sectionClass(presentation, 'dark-band')}>
      <div aria-hidden className="grid-lines" />
      <div className={shellClass(presentation, 'relative')}>
        <SectionHeading id="why-us-heading" onDark {...heading(presentation, { kicker: t.kicker, title: t.title })} />

        <ul className={`mt-12 grid gap-5 ${gridColumns(presentation, 'sm:grid-cols-2 lg:grid-cols-4')}`}>
          {points.map((point, i) => {
            const Icon = ICONS[point.icon] ?? IconGeneral;
            return (
              <li
                key={point.title}
                data-reveal
                style={{ '--d': `${i * 100}ms` } as React.CSSProperties}
                className="band-chip flex h-full flex-col rounded-2xl p-6"
              >
                <div className="flex items-center justify-between">
                  <span aria-hidden className="text-signal flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                    <Icon size={19} />
                  </span>
                  <span aria-hidden className="band-muted font-display text-step-lg font-bold">
                    {localizeDigits(`0${i + 1}`, lang)}
                  </span>
                </div>
                <h3 className="band-text mt-5 font-display text-step-lg font-semibold">{point.title}</h3>
                <p className="band-muted mt-2 text-step-sm leading-relaxed">{point.text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
