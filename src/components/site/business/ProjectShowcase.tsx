'use client';

import { useMemo, useState } from 'react';
import { getDict, type Lang } from '@/lib/i18n';
import type { Project, ProjectCategoryKey } from '@/lib/content/types';
import SectionHeading from '../SectionHeading';
import { gridColumns, heading, sectionClass, shellClass, type SectionPresentation } from '../presentation';
import { CtaRow, FactGrid, MediaFrame, Pill, TagList, VideoBadge } from './primitives';

/**
 * GP-02B — project showcase for actual completed work.
 *
 * Client confidentiality is enforced in the data layer, not here: a project carries a
 * resolved `clientName` only when `client_permission` was set, and the card falls back
 * to the sector label otherwise. Nothing in this component can reveal a name the
 * record did not already permit.
 *
 * Category filtering is client-side over an already-loaded list, so it needs no route
 * and no request. The filter bar only appears when more than one category is present.
 */

export function ProjectCard({ lang, project }: { lang: Lang; project: Project }) {
  const t = getDict(lang).business.projects;

  const ctas = [
    project.liveUrl
      ? { intent: 'explore-product' as const, label: t.viewLive, href: project.liveUrl, external: true, variant: 'link' as const }
      : null,
    { intent: 'similar-project' as const, label: t.similar, href: '#inquiry', variant: 'link' as const },
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <article className="card lift flex h-full flex-col overflow-hidden">
      {project.cover ? (
        <div className="relative">
          <MediaFrame media={project.cover} ratio="16 / 10" className="!rounded-none !border-0 !border-b" />
          {project.video ? <VideoBadge label={t.playVideo} /> : null}
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="accent">{project.categoryLabel}</Pill>
          {project.completedOn ? <Pill>{project.completedOn}</Pill> : null}
        </div>

        <h3 className="text-heading mt-4 font-display text-step-lg font-semibold">{project.title}</h3>

        {/* Client name only when permission was granted; otherwise the sector. */}
        <p className="text-muted mt-1 text-[0.85rem]">
          <span className="font-medium">{project.clientName ? t.client : t.sector}:</span>{' '}
          {project.clientName ?? project.sector}
        </p>

        <p className="text-muted mt-3 text-step-sm leading-relaxed">{project.summary}</p>
        <TagList tags={project.techTags.slice(0, 5)} className="mt-5" />
        <CtaRow ctas={ctas} className="mt-auto pt-6" />
      </div>
    </article>
  );
}

/** The featured project: image-led, with its verified results alongside. */
function FeaturedProject({ lang, project }: { lang: Lang; project: Project }) {
  const t = getDict(lang).business.projects;

  const ctas = [
    project.liveUrl
      ? { intent: 'explore-product' as const, label: t.viewLive, href: project.liveUrl, external: true, variant: 'secondary' as const }
      : null,
    { intent: 'similar-project' as const, label: t.similar, href: '#inquiry', variant: 'primary' as const },
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <article className="card overflow-hidden">
      <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative">
          <MediaFrame
            media={project.cover}
            stretch
            className="!rounded-none !border-0"
            sizes="(min-width: 1024px) 52vw, 100vw"
          />
          {project.video ? <VideoBadge label={t.playVideo} /> : null}
        </div>

        <div className="p-7 sm:p-9 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="accent">{t.featured}</Pill>
            <Pill>{project.categoryLabel}</Pill>
          </div>

          <h3 className="text-heading mt-5 font-display text-step-xl font-bold">{project.title}</h3>
          <p className="text-muted mt-1 text-[0.88rem]">
            <span className="font-medium">{project.clientName ? t.client : t.sector}:</span>{' '}
            {project.clientName ?? project.sector}
            {project.completedOn ? ` · ${t.completed} ${project.completedOn}` : ''}
          </p>

          <p className="text-muted mt-4 leading-relaxed">{project.summary}</p>

          {project.results.length > 0 ? (
            <div className="mt-7">
              <h4 className="text-heading text-step-sm font-semibold uppercase tracking-wide">{t.results}</h4>
              <div className="mt-3">
                <FactGrid
                  facts={project.results}
                  verified={project.resultsVerified}
                  verifiedNote={t.resultsVerified}
                  unverifiedNote={t.resultsUnverified}
                />
              </div>
            </div>
          ) : null}

          {project.techTags.length > 0 ? (
            <>
              <h4 className="text-heading mt-7 text-step-sm font-semibold uppercase tracking-wide">{t.tech}</h4>
              <TagList tags={project.techTags} className="mt-3" />
            </>
          ) : null}

          <CtaRow ctas={ctas} className="mt-8" />
        </div>
      </div>
    </article>
  );
}

export default function ProjectShowcase({
  lang,
  projects,
  viewAllHref,
  presentation,
}: {
  lang: Lang;
  projects: Project[];
  viewAllHref?: string;
  /** GP-04 Page Builder properties. Absent, the section renders as it always has. */
  presentation?: SectionPresentation;
}) {
  const t = getDict(lang).business.projects;

  const featured = projects.find((p) => p.isFeatured) ?? projects[0];
  const rest = useMemo(() => projects.filter((p) => p.id !== featured?.id), [projects, featured]);

  const categories = useMemo(() => {
    const seen = new Map<ProjectCategoryKey, string>();
    for (const p of rest) if (!seen.has(p.category)) seen.set(p.category, p.categoryLabel);
    return [...seen.entries()];
  }, [rest]);

  const [active, setActive] = useState<ProjectCategoryKey | 'all'>('all');
  const shown = active === 'all' ? rest : rest.filter((p) => p.category === active);

  if (projects.length === 0 || !featured) return null;

  return (
    <section id="projects" aria-labelledby="projects-heading" className={sectionClass(presentation, 'band-paper')}>
      <div aria-hidden className="pattern-grid" />
      <div className={shellClass(presentation, 'relative')}>
        <SectionHeading id="projects-heading" {...heading(presentation, { kicker: t.kicker, title: t.title, lead: t.lead })} />

        <div data-reveal className="mt-12">
          <FeaturedProject lang={lang} project={featured} />
        </div>

        {/* Filter only earns its place when there is more than one category to choose. */}
        {categories.length > 1 ? (
          <div className="mt-10 flex flex-wrap items-center gap-2" role="group" aria-label={t.filterLabel}>
            <button
              type="button"
              onClick={() => setActive('all')}
              aria-pressed={active === 'all'}
              className={`min-h-11 rounded-full border px-4 text-step-sm font-semibold transition ${
                active === 'all' ? 'border-transparent bg-signal text-surface' : 'border-line text-muted hover:text-heading'
              }`}
            >
              {t.filterAll}
            </button>
            {categories.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActive(key)}
                aria-pressed={active === key}
                className={`min-h-11 rounded-full border px-4 text-step-sm font-semibold transition ${
                  active === key ? 'border-transparent bg-signal text-surface' : 'border-line text-muted hover:text-heading'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {shown.length > 0 ? (
          <div className={`mt-6 grid gap-6 ${gridColumns(presentation, 'md:grid-cols-2 xl:grid-cols-3')}`}>
            {shown.map((project, i) => (
              <div key={project.id} data-reveal style={{ '--d': `${i * 80}ms` } as React.CSSProperties}>
                <ProjectCard lang={lang} project={project} />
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
