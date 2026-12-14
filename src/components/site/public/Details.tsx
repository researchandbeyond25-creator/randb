import SectionHeading from '../SectionHeading';
import { CheckList, CtaRow, FactGrid, MediaFrame, Pill, TagList, VideoBadge } from '../business/primitives';
import { formatPrice } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import type { CaseStudy, Product, Project, ProjectDetail } from '@/lib/content/types';
import type { PublicService } from '@/lib/cms/resolve';
import { inquiryHref, type IntentValue, type InterestKind } from '@/lib/crm/intents';

/**
 * GP-04 — the detail pages.
 *
 * Three rules carried over from the resolver rather than re-decided here:
 *
 *  - A client's name appears only where the record records permission; otherwise the
 *    sector stands in its place. The component is never handed the name, so it cannot
 *    leak one.
 *  - An outcome figure always carries whether it was verified against client-approved
 *    data. Nothing on these pages presents an unverified number as a measured one.
 *  - A price appears only where the owner chose to show it; otherwise the call to
 *    action asks for a quotation, because nothing is sold through this website.
 */

function Hero({
  kicker,
  title,
  lead,
  pills,
}: {
  kicker: string;
  title: string;
  lead?: string;
  pills?: React.ReactNode;
}) {
  return (
    <section className="band-paper band-edge-bottom section-y-tight">
      <div className="shell">
        {/* The record's name is the page's h1. */}
        <SectionHeading id="detail-heading" kicker={kicker} title={title} lead={lead} level={1} />
        {pills ? <div className="mt-6 flex flex-wrap items-center gap-2">{pills}</div> : null}
      </div>
    </section>
  );
}

function Prose({ title, body }: { title: string; body: string }) {
  if (!body.trim()) return null;
  return (
    <section className="mt-10" data-reveal>
      <h2 className="text-heading font-display text-step-lg font-semibold">{title}</h2>
      {body
        .split(/\n{2,}/)
        .map((para) => para.trim())
        .filter(Boolean)
        .map((para) => (
          <p key={para.slice(0, 40)} className="text-muted mt-3 leading-relaxed">
            {para}
          </p>
        ))}
    </section>
  );
}

/**
 * GP-05 — the enquiry call to action on a detail page.
 *
 * One component for all four record kinds, because the only differences are the intent
 * and the record it names. The link goes to the shared inquiry form with both carried in
 * the query string, so the form can say what the request is about and the lead records it
 * — rather than a visitor arriving at a blank "general consultation" and the owner having
 * to guess which page they came from.
 *
 * The campaign string is threaded through unchanged. That is what keeps a paid click
 * attributed across the hop from a product page to the form; dropping it here would make
 * every detail-page conversion look like direct traffic.
 */
function EnquireCta({
  lang,
  intent,
  kind,
  id,
  label,
  campaign = '',
  variant = 'primary',
  className = 'mt-10',
}: {
  lang: Lang;
  intent: IntentValue;
  kind: InterestKind;
  id: number;
  label: string;
  campaign?: string;
  variant?: 'primary' | 'secondary';
  className?: string;
}) {
  return (
    <p className={className}>
      <a
        href={inquiryHref({ lang, intent, interest: { kind, id }, campaign })}
        className={variant === 'primary' ? 'btn-primary' : 'btn-secondary'}
        data-cta-intent={intent}
      >
        {label}
      </a>
    </p>
  );
}

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <p className="mt-12">
      <a href={href} className="text-muted hover:text-heading inline-flex min-h-11 items-center underline">
        ← {label}
      </a>
    </p>
  );
}

export function ProductDetail({
  lang,
  product,
  campaign = '',
}: {
  lang: Lang;
  product: Product;
  campaign?: string;
}) {
  const t = getDict(lang).business;
  const prefix = lang === 'en' ? '/en' : '';

  return (
    <>
      <Hero
        kicker={t.products.kicker}
        title={product.name}
        lead={product.tagline || undefined}
        pills={
          <>
            <Pill tone="accent">{t.products.availability[product.availability]}</Pill>
            {product.priceLabel ? <Pill>{product.priceLabel}</Pill> : null}
          </>
        }
      />
      <section className="band-canvas section-y">
        <div className="shell grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <Prose title={t.products.features} body={product.description} />
            {product.features.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.products.features}</h2>
                <CheckList items={product.features} className="mt-4" />
              </section>
            ) : null}
            {product.benefits.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.products.benefits}</h2>
                <CheckList items={product.benefits} className="mt-4" />
              </section>
            ) : null}
            {product.techStack.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.products.stack}</h2>
                <TagList tags={product.techStack} className="mt-4" />
              </section>
            ) : null}
            <CtaRow ctas={product.ctas} className="mt-10" />
            {/* Two different requests, so two different intents: asking about the
                product and asking to be shown it are not the same conversation, and the
                lead records which one arrived. */}
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <EnquireCta
                lang={lang}
                intent="product-inquiry"
                kind="product"
                id={product.id}
                label={lang === 'bn' ? 'এই প্রোডাক্ট সম্পর্কে জানতে চাই' : 'Ask about this product'}
                campaign={campaign}
                className=""
              />
              <EnquireCta
                lang={lang}
                intent="product-demo"
                kind="product"
                id={product.id}
                label={lang === 'bn' ? 'ডেমো দেখতে চাই' : 'Request a demonstration'}
                campaign={campaign}
                variant="secondary"
                className=""
              />
            </div>
            <BackLink href={`${prefix}/products`} label={t.products.viewAll} />
          </div>

          <aside className="min-w-0 space-y-5">
            {product.demoVideo ? (
              <div className="relative">
                <MediaFrame media={product.demoVideo} ratio="16 / 9" sizes="(min-width: 1024px) 35vw, 100vw" />
                <VideoBadge label={t.products.playVideo} />
              </div>
            ) : product.cover ? (
              <MediaFrame media={product.cover} ratio="16 / 9" sizes="(min-width: 1024px) 35vw, 100vw" />
            ) : null}
            {product.gallery.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {product.gallery.map((shot) => (
                  <MediaFrame key={shot.id} media={shot} ratio="4 / 3" sizes="(min-width: 1024px) 18vw, 45vw" />
                ))}
              </div>
            ) : null}
          </aside>
        </div>
      </section>
    </>
  );
}

export function ProjectDetailView({
  lang,
  project,
  campaign = '',
}: {
  lang: Lang;
  project: ProjectDetail;
  campaign?: string;
}) {
  const t = getDict(lang).business;
  const prefix = lang === 'en' ? '/en' : '';

  return (
    <>
      <Hero
        kicker={t.projects.kicker}
        title={project.title}
        lead={project.summary || undefined}
        pills={
          <>
            <Pill tone="accent">{project.categoryLabel}</Pill>
            {/* The resolver supplies a name only where the record records permission. */}
            <Pill>
              {project.clientName
                ? `${t.projects.client}: ${project.clientName}`
                : `${t.projects.sector}: ${project.sector}`}
            </Pill>
            {project.completedOn ? <Pill>{`${t.projects.completed}: ${project.completedOn}`}</Pill> : null}
          </>
        }
      />
      <section className="band-canvas section-y">
        <div className="shell grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <Prose title={t.projects.overview} body={project.overview} />
            <Prose title={t.projects.requirement} body={project.requirement} />
            <Prose title={t.projects.challenge} body={project.challenge} />
            <Prose title={t.projects.approach} body={project.approach} />
            <Prose title={t.projects.solution} body={project.solution} />
            {project.deliverables.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.projects.deliverables}</h2>
                <CheckList items={project.deliverables} className="mt-4" />
              </section>
            ) : null}
            {project.results.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.projects.results}</h2>
                <div className="mt-4">
                  <FactGrid
                    facts={project.results}
                    verified={project.resultsVerified}
                    verifiedNote={t.projects.resultsVerified}
                    unverifiedNote={t.projects.resultsUnverified}
                  />
                </div>
              </section>
            ) : null}
            {project.liveUrl ? (
              <p className="mt-8">
                <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                  {t.projects.viewLive}
                </a>
              </p>
            ) : null}
            <EnquireCta
              lang={lang}
              intent="similar-project"
              kind="project"
              id={project.id}
              label={getDict(lang).business.projects.similar}
              campaign={campaign}
            />
            <BackLink href={`${prefix}/projects`} label={t.projects.viewAll} />
          </div>

          <aside className="min-w-0 space-y-5">
            {project.video ? (
              <div className="relative">
                <MediaFrame media={project.video} ratio="16 / 9" sizes="(min-width: 1024px) 35vw, 100vw" />
                <VideoBadge label={t.projects.playVideo} />
              </div>
            ) : project.cover ? (
              <MediaFrame media={project.cover} ratio="16 / 9" sizes="(min-width: 1024px) 35vw, 100vw" />
            ) : null}
            {project.gallery.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {project.gallery.map((shot) => (
                  <MediaFrame key={shot.id} media={shot} ratio="4 / 3" sizes="(min-width: 1024px) 18vw, 45vw" />
                ))}
              </div>
            ) : null}
            {project.techTags.length ? (
              <div>
                <h2 className="text-heading font-display text-step-sm font-semibold uppercase tracking-wide">
                  {t.projects.tech}
                </h2>
                <TagList tags={project.techTags} className="mt-3" />
              </div>
            ) : null}
          </aside>
        </div>
      </section>
    </>
  );
}

export function CaseStudyDetail({
  lang,
  caseStudy,
  summary,
  evidenceNote,
  project,
  campaign = '',
}: {
  lang: Lang;
  caseStudy: CaseStudy;
  summary: string;
  evidenceNote: string;
  project: Project | null;
  campaign?: string;
}) {
  const t = getDict(lang).business;
  const prefix = lang === 'en' ? '/en' : '';

  return (
    <>
      <Hero kicker={t.caseStudies.kicker} title={caseStudy.title} lead={summary || undefined} />
      <section className="band-canvas section-y">
        <div className="shell grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <Prose title={t.caseStudies.problem} body={caseStudy.problem} />
            <Prose title={t.caseStudies.methodology} body={caseStudy.methodology} />
            <Prose title={t.caseStudies.solution} body={caseStudy.solution} />
            <Prose title={t.caseStudies.implementation} body={caseStudy.implementation} />
            {caseStudy.outcomes.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.caseStudies.outcomes}</h2>
                <div className="mt-4">
                  <FactGrid
                    facts={caseStudy.outcomes}
                    verified={caseStudy.outcomesVerified}
                    verifiedNote={t.caseStudies.outcomesVerified}
                    unverifiedNote={t.caseStudies.outcomesUnverified}
                  />
                </div>
                {evidenceNote.trim() ? <p className="text-muted mt-3 text-step-sm">{evidenceNote}</p> : null}
              </section>
            ) : null}
            {/* The linked project supplies the facts rather than the case study
                restating them, so the two cannot drift into different accounts. */}
            {project ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.projects.title}</h2>
                <p className="text-muted mt-3 leading-relaxed">{project.summary}</p>
                <a href={`${prefix}/projects/${project.slug}`} className="btn-secondary mt-5">
                  {t.projects.viewAll}
                </a>
              </section>
            ) : null}
            <EnquireCta
              lang={lang}
              intent="project-discussion"
              kind="case_study"
              id={caseStudy.id}
              label={lang === 'bn' ? 'এরকম কাজ নিয়ে আলোচনা করুন' : 'Discuss work like this'}
              campaign={campaign}
            />
            <BackLink href={`${prefix}/case-studies`} label={t.caseStudies.title} />
          </div>

          <aside className="min-w-0 space-y-5">
            {caseStudy.cover ? (
              <MediaFrame media={caseStudy.cover} ratio="4 / 3" sizes="(min-width: 1024px) 35vw, 100vw" />
            ) : null}
            {caseStudy.visuals.map((visual) => (
              <MediaFrame key={visual.id} media={visual} ratio="4 / 3" sizes="(min-width: 1024px) 35vw, 100vw" />
            ))}
          </aside>
        </div>
      </section>
    </>
  );
}

export function ServiceDetail({
  lang,
  service,
  campaign = '',
}: {
  lang: Lang;
  service: PublicService;
  campaign?: string;
}) {
  const t = getDict(lang);
  const prefix = lang === 'en' ? '/en' : '';

  return (
    <>
      <Hero
        kicker={t.services.kicker}
        title={service.title}
        lead={service.summary || undefined}
        pills={
          <Pill tone="accent">
            {service.price !== null
              ? t.services.priceFrom(formatPrice(service.price, lang))
              : t.services.pricePerProject}
          </Pill>
        }
      />
      <section className="band-canvas section-y">
        <div className="shell grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <Prose title={t.business.pages.services.title} body={service.detail} />
            {service.features.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">{t.business.products.features}</h2>
                <CheckList items={service.features} className="mt-4" />
              </section>
            ) : null}
            {service.deliverables.length ? (
              <section className="mt-10" data-reveal>
                <h2 className="text-heading font-display text-step-lg font-semibold">
                  {t.business.projects.deliverables}
                </h2>
                <CheckList items={service.deliverables} className="mt-4" />
              </section>
            ) : null}
            <CtaRow ctas={service.cta ? [service.cta] : []} className="mt-10" />
            {/* The owner's own button, where they have set one, plus the service enquiry.
                Previously this link went to a bare "#inquiry" on the homepage, so the
                lead arrived with no idea which service had been read. */}
            <EnquireCta
              lang={lang}
              intent="service-inquiry"
              kind="service"
              id={service.id}
              label={t.business.pages.talkToUs}
              campaign={campaign}
              variant={service.cta ? 'secondary' : 'primary'}
            />
            <BackLink href={`${prefix}/services`} label={t.business.pages.services.title} />
          </div>
          <aside className="min-w-0">
            {service.cover ? (
              <MediaFrame media={service.cover} ratio="4 / 3" sizes="(min-width: 1024px) 35vw, 100vw" />
            ) : null}
          </aside>
        </div>
      </section>
    </>
  );
}
