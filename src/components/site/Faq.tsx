'use client';

import { useState } from 'react';
import { IconChat, IconPlus } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { LandingFaq } from '@/lib/types';
import SectionHeading from './SectionHeading';
import { heading, sectionBandClass, shellPaddedClass, type SectionPresentation } from './presentation';

export default function Faq({
  lang,
  faqs,
  whatsappUrl,
  presentation,
}: {
  lang: Lang;
  faqs: LandingFaq[];
  whatsappUrl: string;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).faq;
  const [open, setOpen] = useState<number | null>(faqs[0]?.id ?? null);

  if (faqs.length === 0) return null;

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={sectionBandClass(presentation, 'band-canvas', 'band-edge-top has-pattern')}
    >
      <div aria-hidden className="pattern-wash" />
      <div className={shellPaddedClass(presentation, 'grid gap-12 lg:grid-cols-[0.78fr_1.22fr]')}>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading id="faq-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />
          {whatsappUrl && (
            <div data-reveal style={{ '--d': '120ms' } as React.CSSProperties} className="card mt-8 p-6">
              <p className="text-ink text-step-sm leading-relaxed">{t.more}</p>
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-outline mt-3 !py-2.5">
                <IconChat size={19} />
                {t.moreCta}
              </a>
            </div>
          )}
        </div>

        <ul className="space-y-3">
          {faqs.map((faq, i) => {
            const isOpen = open === faq.id;
            return (
              <li key={faq.id} data-reveal style={{ '--d': `${Math.min(i, 5) * 70}ms` } as React.CSSProperties}>
                <div
                  className={`card transition-[border-color,box-shadow] duration-300 ${
                    isOpen ? 'border-signal/50' : 'hover:border-signal/40'
                  }`}
                  style={isOpen ? undefined : { boxShadow: 'var(--rb-shadow-xs)' }}
                >
                  <h3 className="font-sans">
                    <button
                      type="button"
                      id={`faq-q-${faq.id}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-a-${faq.id}`}
                      onClick={() => setOpen(isOpen ? null : faq.id)}
                      className="text-heading flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-step-md font-semibold"
                    >
                      {faq.question}
                      <span
                        aria-hidden
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color] duration-300 ${
                          isOpen ? 'rotate-45 bg-brand-orange text-navy-950' : 'bg-surface-2 text-heading'
                        }`}
                      >
                        <IconPlus size={18} />
                      </span>
                    </button>
                  </h3>
                  <div
                    id={`faq-a-${faq.id}`}
                    role="region"
                    aria-labelledby={`faq-q-${faq.id}`}
                    aria-hidden={!isOpen}
                    data-open={isOpen}
                    className="accordion-body"
                  >
                    <div>
                      <p className="text-muted border-line mx-5 mb-5 whitespace-pre-line border-t pr-7 pt-4 text-step-sm leading-relaxed">
                        {faq.answer}
                      </p>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
