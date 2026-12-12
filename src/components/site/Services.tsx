import { IconArrowRight, IconCheck, ServiceIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import type { LandingService } from '@/lib/types';
import SectionHeading from './SectionHeading';
import { gridColumns, heading, sectionBandClass, shellPaddedClass, type SectionPresentation } from './presentation';
import SpotlightCard from './SpotlightCard';

/**
 * Per-service accent, derived from position so it is stable for a given ordering and
 * needs no new database column. Feeds the icon plate and the card's top edge, giving each
 * service a visual identity instead of four identical blue tiles.
 */
const ACCENTS = [
  { from: '#13d5fb', to: '#025afc', ring: 'rgb(2 90 252 / 0.22)' },
  { from: '#8425e0', to: '#025afc', ring: 'rgb(132 37 224 / 0.22)' },
  { from: '#f5b113', to: '#fc5f2c', ring: 'rgb(245 138 20 / 0.24)' },
  { from: '#0299fa', to: '#8425e0', ring: 'rgb(2 153 250 / 0.22)' },
] as const;

/**
 * GP-02A composition.
 *
 * Before: a uniform 2-column grid of identical cards — same size, same blue icon tile,
 * same internal order. Nothing distinguished one service from another.
 *
 * Now: an editorial bento. The first service becomes a feature panel spanning the full
 * width with a two-column interior (positioning left, capability list right); the rest
 * sit compactly beneath. Each card carries a per-service accent and a top edge that draws
 * in on hover, and title / summary / features / action now read as four distinct levels.
 *
 * Database-driven content and the per-service inquiry action (`data-service-id`) are
 * unchanged. Layout adapts to however many services exist — no placeholder is invented.
 */
export default function Services({
  lang,
  services,
  presentation,
}: {
  lang: Lang;
  services: LandingService[];
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).services;
  if (services.length === 0) return null;

  const [feature, ...rest] = services;
  const featureAccent = ACCENTS[0];

  const priceTag = (service: LandingService) =>
    service.price !== null ? t.priceFrom(formatPrice(service.price, lang)) : t.pricePerProject;

  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className={sectionBandClass(presentation, 'band-paper', 'band-edge-top band-edge-bottom has-pattern')}
    >
      <div aria-hidden className="pattern-grid" />
      <div className={shellPaddedClass(presentation)}>
        <SectionHeading id="services-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        {/* Feature panel — the lead service, given room to argue for itself. */}
        <div data-reveal className="mt-12">
          <SpotlightCard
            className="card svc-card relative overflow-hidden p-6 sm:p-8 lg:p-10"
            style={{ '--svc-from': featureAccent.from, '--svc-to': featureAccent.to } as React.CSSProperties}
          >
            <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
              <div>
                <div className="flex flex-wrap items-center gap-4">
                  <span
                    className="icon-tile flex h-14 w-14 items-center justify-center rounded-2xl text-white"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${featureAccent.from}, ${featureAccent.to})`,
                      boxShadow: `0 12px 26px -12px ${featureAccent.ring}`,
                    }}
                  >
                    <ServiceIcon name={feature.icon} size={28} />
                  </span>
                  <span className="border-line-strong bg-surface-2 text-heading rounded-full border px-3 py-1 text-step-xs font-medium">
                    {priceTag(feature)}
                  </span>
                </div>

                <h3 className="text-heading mt-6 font-display text-step-xl font-semibold">{feature.title}</h3>
                {feature.summary && (
                  <p className="text-muted mt-3 max-w-[52ch] text-step-md leading-relaxed">{feature.summary}</p>
                )}

                <a
                  href="#inquiry"
                  data-service-id={feature.id}
                  className="group/link text-signal hover:text-signal-600 mt-7 inline-flex min-h-11 items-center gap-2 font-semibold"
                >
                  {t.request}
                  <IconArrowRight
                    size={18}
                    className="transition-transform duration-300 group-hover/link:translate-x-1.5"
                  />
                </a>
              </div>

              {feature.features.length > 0 && (
                <ul className="border-line grid content-start gap-x-6 gap-y-3 border-t pt-7 sm:grid-cols-2 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
                  {feature.features.map((item) => (
                    <li key={item} className="text-ink flex gap-2.5 text-step-sm">
                      <span className="bg-signal-soft text-signal mt-[0.3rem] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full">
                        <IconCheck size={11} strokeWidth={3} />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SpotlightCard>
        </div>

        {/* Remaining services, compact. */}
        {rest.length > 0 && (
          <div
            className={`mt-6 grid gap-6 ${gridColumns(
              presentation,
              rest.length === 1 ? '' : rest.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3',
            )}`}
          >
            {rest.map((service, i) => {
              const accent = ACCENTS[(i + 1) % ACCENTS.length];
              return (
                <div key={service.id} data-reveal style={{ '--d': `${i * 110}ms` } as React.CSSProperties}>
                  <SpotlightCard
                    className="card svc-card flex h-full flex-col overflow-hidden p-6 sm:p-7"
                    style={{ '--svc-from': accent.from, '--svc-to': accent.to } as React.CSSProperties}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className="icon-tile flex h-12 w-12 items-center justify-center rounded-xl text-white"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${accent.from}, ${accent.to})`,
                          boxShadow: `0 10px 22px -12px ${accent.ring}`,
                        }}
                      >
                        <ServiceIcon name={service.icon} size={24} />
                      </span>
                      <span className="border-line-strong bg-surface-2 text-heading rounded-full border px-2.5 py-1 text-step-xs font-medium">
                        {priceTag(service)}
                      </span>
                    </div>

                    <h3 className="text-heading mt-5 font-display text-step-lg font-semibold">{service.title}</h3>
                    {service.summary && (
                      <p className="text-muted mt-2 text-step-sm leading-relaxed">{service.summary}</p>
                    )}

                    {service.features.length > 0 && (
                      <ul className="text-ink mt-5 space-y-2 text-step-sm">
                        {service.features.map((item) => (
                          <li key={item} className="flex gap-2.5">
                            <span className="bg-signal-soft text-signal mt-[0.3rem] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full">
                              <IconCheck size={11} strokeWidth={3} />
                            </span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="border-line mt-auto border-t pt-5">
                      <a
                        href="#inquiry"
                        data-service-id={service.id}
                        className="group/link text-signal hover:text-signal-600 inline-flex min-h-11 items-center gap-2 font-semibold"
                      >
                        {t.request}
                        <IconArrowRight
                          size={18}
                          className="transition-transform duration-300 group-hover/link:translate-x-1.5"
                        />
                      </a>
                    </div>
                  </SpotlightCard>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
