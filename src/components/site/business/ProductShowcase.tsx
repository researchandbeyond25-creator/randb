import { getDict, type Lang } from '@/lib/i18n';
import type { Product } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { gridColumns, heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';
import { CheckList, CtaRow, MediaFrame, Pill, TagList, VideoBadge } from './primitives';

/**
 * GP-02B — product showcase.
 *
 * Products are owned digital products and reusable solutions, which is a different
 * thing from completed client work; projects live in `ProjectShowcase`. The section
 * renders nothing when no product is published, so it stays off the homepage until
 * the owner has real products in the CMS (GP-04).
 *
 * Composition: the first featured product becomes a full-width panel with its gallery;
 * the rest fall into a card collection beneath it.
 */

function availabilityTone(availability: Product['availability']) {
  return availability === 'available' || availability === 'beta' ? 'accent' : 'neutral';
}

/** One product as a card. Used by the collection and reusable on a products index. */
export function ProductCard({ lang, product }: { lang: Lang; product: Product }) {
  const t = getDict(lang).business.products;

  return (
    <article className="card lift flex h-full flex-col overflow-hidden">
      {product.cover ? <MediaFrame media={product.cover} ratio="16 / 9" className="!rounded-none !border-0 !border-b" /> : null}

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={availabilityTone(product.availability)}>{t.availability[product.availability]}</Pill>
          {product.priceLabel ? <Pill>{product.priceLabel}</Pill> : null}
        </div>

        <h3 className="text-heading mt-4 font-display text-step-lg font-semibold">{product.name}</h3>
        {product.tagline ? <p className="text-signal mt-1 text-step-sm font-medium">{product.tagline}</p> : null}
        <p className="text-muted mt-3 text-step-sm leading-relaxed">{product.description}</p>

        <CheckList items={product.features.slice(0, 4)} className="mt-5" />
        <TagList tags={product.techStack.slice(0, 5)} className="mt-5" />

        <CtaRow ctas={product.ctas} className="mt-auto pt-6" />
      </div>
    </article>
  );
}

/** The featured product: a wide panel with the gallery alongside the detail. */
function FeaturedProduct({ lang, product }: { lang: Lang; product: Product }) {
  const t = getDict(lang).business.products;
  const shots = product.gallery.slice(0, 2);

  return (
    <article className="card overflow-hidden">
      <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
        <div className="p-7 sm:p-9 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="accent">{t.featured}</Pill>
            <Pill tone={availabilityTone(product.availability)}>{t.availability[product.availability]}</Pill>
            {product.priceLabel ? <Pill>{product.priceLabel}</Pill> : null}
          </div>

          <h3 className="text-heading mt-5 font-display text-step-xl font-bold">{product.name}</h3>
          {product.tagline ? <p className="text-signal mt-2 font-medium">{product.tagline}</p> : null}
          <p className="text-muted mt-4 leading-relaxed">{product.description}</p>

          {product.benefits.length > 0 ? (
            <>
              <h4 className="text-heading mt-7 text-step-sm font-semibold uppercase tracking-wide">{t.benefits}</h4>
              <CheckList items={product.benefits.slice(0, 5)} className="mt-3" />
            </>
          ) : null}

          {product.techStack.length > 0 ? (
            <>
              <h4 className="text-heading mt-7 text-step-sm font-semibold uppercase tracking-wide">{t.stack}</h4>
              <TagList tags={product.techStack} className="mt-3" />
            </>
          ) : null}

          <CtaRow ctas={product.ctas} className="mt-8" />
        </div>

        {/* Gallery well. Content-aligned to the top so a short copy column does not
            stretch the media, and the screenshots pair up once there is more than one. */}
        <div className="border-line bg-surface-2 relative content-start gap-4 border-t p-7 sm:p-9 lg:border-l lg:border-t-0">
          {product.demoVideo ? (
            <div className="relative">
              <MediaFrame media={product.demoVideo} ratio="16 / 9" sizes="(min-width: 1024px) 45vw, 100vw" />
              <VideoBadge label={t.playVideo} />
            </div>
          ) : null}
          {shots.length > 0 ? (
            <div className={`mt-4 grid gap-4 ${shots.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {shots.map((shot) => (
                <MediaFrame key={shot.id} media={shot} ratio="4 / 3" sizes="(min-width: 1024px) 22vw, 50vw" />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default function ProductShowcase({
  lang,
  products,
  viewAllHref,
  presentation,
}: {
  lang: Lang;
  products: Product[];
  /** Only supplied once a products index route exists. Omitted, no link is rendered. */
  viewAllHref?: string;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.products;
  if (products.length === 0) return null;

  const featured = products.find((p) => p.isFeatured) ?? products[0];
  const rest = products.filter((p) => p.id !== featured.id);

  return (
    <section id="products" aria-labelledby="products-heading" className={sectionClass(presentation, 'band-canvas')}>
      <div className={shellClass(presentation)}>
        <SectionHeading id="products-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div data-reveal className="mt-12">
          <FeaturedProduct lang={lang} product={featured} />
        </div>

        {rest.length > 0 ? (
          <div
            className={`mt-6 grid gap-6 ${gridColumns(
              presentation,
              rest.length === 1 ? '' : rest.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3',
            )}`}
          >
            {rest.map((product, i) => (
              <div key={product.id} data-reveal style={{ '--d': `${i * 90}ms` } as React.CSSProperties}>
                <ProductCard lang={lang} product={product} />
              </div>
            ))}
          </div>
        ) : null}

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
