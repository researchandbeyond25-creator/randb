import { IconAnalysis, IconMl, IconResearch } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { Capability, PillarKey } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';

/**
 * GP-02B — the business capability strip.
 *
 * Sits directly under the hero and states the three approved pillars: Research
 * (Knowledge & Discovery), Intelligence (Data & AI) and Technology (Software &
 * Innovation). This is positioning the owner approved, not a capability claim about
 * specific deliverables — individual offerings stay in the database-driven services
 * section where the owner authors them.
 *
 * Capabilities beyond the three pillars are passed in as data and appended.
 */

const PILLAR_ICON: Record<PillarKey, typeof IconResearch> = {
  research: IconResearch,
  intelligence: IconAnalysis,
  technology: IconMl,
};

const PILLAR_ACCENT: Record<PillarKey, { from: string; to: string }> = {
  research: { from: '#0b4fd8', to: '#2f8bff' },
  intelligence: { from: '#7a2ff2', to: '#b45cff' },
  technology: { from: '#f08a1c', to: '#ff6a3d' },
};

export default function CapabilityStrip({
  lang,
  capabilities,
  presentation,
}: {
  lang: Lang;
  capabilities: Capability[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.pillars;
  if (capabilities.length === 0) return null;

  return (
    <section id="capabilities" aria-labelledby="capabilities-heading" className={sectionClass(presentation, 'band-paper')}>
      <div aria-hidden className="pattern-dots" />
      <div className={shellClass(presentation, 'relative')}>
        <SectionHeading id="capabilities-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl md:grid-cols-3">
          {capabilities.map((cap, i) => {
            const Icon = PILLAR_ICON[cap.pillar];
            const accent = PILLAR_ACCENT[cap.pillar];
            const body = (
              <>
                <span
                  aria-hidden
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                  style={{ background: `linear-gradient(135deg, ${accent.from}, ${accent.to})` }}
                >
                  <Icon size={21} />
                </span>
                <h3 className="text-heading mt-5 font-display text-step-lg font-semibold">{cap.title}</h3>
                <p className="text-muted mt-2 text-step-sm leading-relaxed">{cap.summary}</p>
              </>
            );

            return (
              <li
                key={cap.pillar + cap.title}
                data-reveal
                style={{ '--d': `${i * 110}ms` } as React.CSSProperties}
                className="bg-surface p-7 sm:p-8"
              >
                {/* Only becomes a link when the destination actually exists. */}
                {cap.href ? (
                  <a href={cap.href} className="block focus-visible:outline-none">
                    {body}
                  </a>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
