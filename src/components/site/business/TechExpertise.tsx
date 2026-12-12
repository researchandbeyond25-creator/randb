import Image from 'next/image';
import { getDict, type Lang } from '@/lib/i18n';
import type { TechnologyGroup } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';

/**
 * GP-02B — technology and expertise.
 *
 * Replaces the scrolling text marquee with a categorised showcase: each group states
 * what the team uses those tools *for*, which the marquee could not do.
 *
 * Deliberately plain about what it claims. These are tools the team works in. A logo
 * appears only where the owner has supplied one they hold the right to display, and
 * nothing here implies a certification, partnership or vendor endorsement.
 */
export default function TechExpertise({
  lang,
  groups,
  presentation,
}: {
  lang: Lang;
  groups: TechnologyGroup[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.technology;
  if (groups.length === 0) return null;

  return (
    <section id="technology" aria-labelledby="technology-heading" className={sectionClass(presentation, 'band-canvas')}>
      <div className={shellClass(presentation)}>
        <SectionHeading id="technology-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl md:grid-cols-2 lg:grid-cols-3">
          {groups.map((group, i) => (
            <section
              key={group.id}
              data-reveal
              style={{ '--d': `${i * 80}ms` } as React.CSSProperties}
              className="bg-surface p-7"
              aria-labelledby={`tech-group-${group.id}`}
            >
              <h3 id={`tech-group-${group.id}`} className="text-heading font-display text-step-lg font-semibold">
                {group.name}
              </h3>
              <p className="text-muted mt-2 text-step-sm leading-relaxed">{group.summary}</p>

              <ul className="mt-5 flex flex-wrap gap-2">
                {group.items.map((item) => (
                  <li
                    key={item.name}
                    className="border-line bg-bg text-ink flex items-center gap-2 rounded-lg border px-3 py-2 text-[0.85rem] font-medium"
                  >
                    {item.logo?.url ? (
                      <Image
                        src={item.logo.url}
                        alt=""
                        aria-hidden
                        width={16}
                        height={16}
                        className="h-4 w-4 object-contain"
                      />
                    ) : null}
                    {item.name}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
