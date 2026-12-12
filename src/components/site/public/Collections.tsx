import SectionHeading from '../SectionHeading';
import { ProductCard } from '../business/ProductShowcase';
import { ProjectCard } from '../business/ProjectShowcase';
import { CheckList, CtaLink, MediaFrame, Pill } from '../business/primitives';
import { formatPrice } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import type { CaseStudy, Product, Project } from '@/lib/content/types';
import type { PublicService } from '@/lib/cms/resolve';

/**
 * GP-04 — the collection pages.
 *
 * Each lists every published record of one kind, using the same card the homepage uses,
 * so a product reads the same way wherever a visitor meets it. The homepage shows a
 * selection; these pages are the complete list.
 *
 * A collection with nothing published says so in one line. It does not 404 — the
 * address is a real part of the site and will fill up — and it does not show a
 * "coming soon" promise.
 */

function Empty({ text }: { text: string }) {
  return (
    <p className="text-muted mt-10 text-step-md" data-reveal>
      {text}
    </p>
  );
}

function Shell({
  id,
  kicker,
  title,
  lead,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="band-canvas section-y">
      <div className="shell">
        {/* The collection's own title is the page's h1: this page is about nothing else. */}
        <SectionHeading id={`${id}-heading`} kicker={kicker} title={title} lead={lead} level={1} />
        {children}
      </div>
    </section>
  );
}

export function ProductsCollection({ lang, products }: { lang: Lang; products: Product[] }) {
  const t = getDict(lang).business;
  return (
    <Shell id="products" kicker={t.products.kicker} title={t.products.title} lead={t.products.lead}>
      {products.length ? (
        <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {products.map((product, i) => (
            <div key={product.id} data-reveal style={{ '--d': `${i * 80}ms` } as React.CSSProperties}>
              <ProductCard lang={lang} product={product} />
            </div>
          ))}
        </div>
      ) : (
        <Empty text={t.pages.empty} />
      )}
    </Shell>
  );
}

export function ProjectsCollection({ lang, projects }: { lang: Lang; projects: Project[] }) {
  const t = getDict(lang).business;
  return (
    <Shell id="projects" kicker={t.projects.kicker} title={t.projects.title} lead={t.projects.lead}>
      {projects.length ? (
        <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project, i) => (
            <div key={project.id} data-reveal style={{ '--d': `${i * 80}ms` } as React.CSSProperties}>
              <ProjectCard lang={lang} project={project} />
            </div>
          ))}
        </div>
      ) : (
        <Empty text={t.pages.empty} />
      )}
    </Shell>
  );
}

export function CaseStudiesCollection({ lang, caseStudies }: { lang: Lang; caseStudies: CaseStudy[] }) {
  const t = getDict(lang).business;
  return (
    <Shell id="case-studies" kicker={t.caseStudies.kicker} title={t.caseStudies.title} lead={t.caseStudies.lead}>
      {caseStudies.length ? (
        <ul className="mt-12 space-y-6">
          {caseStudies.map((study, i) => (
            <li key={study.id} data-reveal style={{ '--d': `${i * 90}ms` } as React.CSSProperties}>
              <article className="card overflow-hidden">
                <div className={`grid ${study.cover ? 'lg:grid-cols-[0.8fr_1.2fr]' : ''}`}>
                  {study.cover ? (
                    <MediaFrame media={study.cover} ratio="4 / 3" className="!rounded-none !border-0" sizes="(min-width: 1024px) 35vw, 100vw" />
                  ) : null}
                  <div className="p-7 sm:p-9">
                    {study.isFeatured ? <Pill tone="accent">{t.caseStudies.kicker}</Pill> : null}
                    <h2 className="text-heading mt-3 font-display text-step-xl font-bold">{study.title}</h2>
                    <p className="text-muted mt-3 leading-relaxed">{study.problem}</p>
                    <a href={`${lang === 'en' ? '/en' : ''}/case-studies/${study.slug}`} className="btn-secondary mt-6">
                      {t.caseStudies.readMore}
                    </a>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <Empty text={t.pages.empty} />
      )}
    </Shell>
  );
}

export function ServicesCollection({ lang, services }: { lang: Lang; services: PublicService[] }) {
  const t = getDict(lang);
  const prefix = lang === 'en' ? '/en' : '';
  return (
    <Shell id="services" kicker={t.services.kicker} title={t.business.pages.services.title} lead={t.business.pages.services.lead}>
      {services.length ? (
        <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service, i) => (
            <article
              key={service.id}
              data-reveal
              style={{ '--d': `${i * 80}ms` } as React.CSSProperties}
              className="card lift flex h-full flex-col overflow-hidden"
            >
              {service.cover ? (
                <MediaFrame media={service.cover} ratio="16 / 9" className="!rounded-none !border-0 !border-b" />
              ) : null}
              <div className="flex flex-1 flex-col p-6 sm:p-7">
                <Pill>
                  {service.price !== null
                    ? t.services.priceFrom(formatPrice(service.price, lang))
                    : t.services.pricePerProject}
                </Pill>
                <h2 className="text-heading mt-4 font-display text-step-lg font-semibold">{service.title}</h2>
                <p className="text-muted mt-3 text-step-sm leading-relaxed">{service.summary}</p>
                <CheckList items={service.features.slice(0, 4)} className="mt-5" />
                <div className="mt-auto pt-6">
                  {service.slug ? (
                    <a href={`${prefix}/services/${service.slug}`} className="btn-secondary">
                      {t.business.caseStudies.readMore}
                    </a>
                  ) : (
                    <CtaLink cta={service.cta} />
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty text={t.business.pages.empty} />
      )}
    </Shell>
  );
}
