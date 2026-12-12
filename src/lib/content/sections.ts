/**
 * GP-02B — the homepage section registry.
 *
 * The approved architecture names 19 supported section types. That is an inventory,
 * not an instruction to render all 19: a homepage that shows every section would be
 * long and repetitive, and most sections have no owner content yet.
 *
 * So this module holds three things:
 *
 *   SECTION_ORDER      the default reading order,
 *   DEFAULT_SECTIONS   which are enabled out of the box,
 *   isSectionRenderable  whether a section has anything real to show right now.
 *
 * A section reaches the public page only when it is enabled AND renderable. Until
 * GP-04 supplies products, projects, case studies and the rest, those sections are
 * enabled but not renderable, so they stay hidden without any special-casing at the
 * call site. The isolated showcase preview passes populated fixtures through the same
 * predicate, which is why the preview can exercise a section the homepage hides.
 */

import type { BusinessContent, LandingLikeContent, SectionConfig, SectionKey } from './types';

/** Default reading order for the business homepage. */
export const SECTION_ORDER: SectionKey[] = [
  'announcement',
  'header',
  'hero',
  'capabilities',
  'services',
  'products',
  'projects',
  'case-studies',
  'industries',
  'technology',
  'why-us',
  'process',
  'about',
  'testimonials',
  'insights',
  'faq',
  'consultation',
  'final-cta',
  'footer',
];

/**
 * Sections that are structural rather than content-driven. They always render and are
 * not subject to the "hide when empty" rule.
 */
export const STRUCTURAL_SECTIONS: ReadonlySet<SectionKey> = new Set<SectionKey>([
  'header',
  'hero',
  'consultation',
  'footer',
]);

/**
 * The default enabled set. Everything in the inventory is *supported*; this is what a
 * fresh install shows. Sections whose data does not exist yet are still enabled — they
 * simply fail the renderable check and stay hidden, so they light up automatically
 * once the owner publishes content rather than needing a code change.
 */
export const DEFAULT_SECTIONS: SectionConfig[] = SECTION_ORDER.map((key, i) => ({
  key,
  enabled: true,
  sort_order: (i + 1) * 10,
}));

/**
 * Does this section have real content to show?
 *
 * This is the single gate that keeps empty, unpublished or unverified sections off the
 * public website. It is deliberately conservative: a section with nothing in it is not
 * rendered, so the homepage never shows a heading above blank space.
 */
export function isSectionRenderable(
  key: SectionKey,
  business: BusinessContent,
  landing: LandingLikeContent,
): boolean {
  if (STRUCTURAL_SECTIONS.has(key)) return true;

  switch (key) {
    case 'announcement':
      return business.announcement !== null;
    case 'capabilities':
      return business.capabilities.length > 0;
    case 'services':
      return landing.services.length > 0;
    case 'products':
      return business.products.length > 0;
    case 'projects':
      return business.projects.length > 0;
    case 'case-studies':
      return business.caseStudies.length > 0;
    case 'industries':
      return business.industries.length > 0;
    case 'technology':
      // Always renderable: the existing tool marquee is the fallback, and the richer
      // grouped showcase supersedes it once the owner publishes technology groups.
      // Replacing the marquee outright would have removed real published content.
      return true;
    case 'why-us':
      return business.whyUs.length > 0;
    case 'process':
      // GP-04A: the steps are owner records now, so the section follows them. With none
      // published it is hidden, exactly like every other content section.
      return business.processSteps.length > 0;
    case 'about':
      return Boolean(landing.aboutText) || landing.stats.length > 0 || business.team.length > 0;
    case 'testimonials':
      return landing.testimonials.length > 0;
    case 'insights':
      return business.insights.length > 0;
    case 'faq':
      return landing.faqs.length > 0;
    case 'final-cta':
      return business.finalCta !== null;
    default:
      return false;
  }
}

/**
 * Resolves the configured sections into the ordered list a page should actually render.
 * Callers iterate the result rather than hard-coding a sequence of JSX, which is what
 * makes the future Homepage Section Manager a data change instead of a code change.
 */
export function resolveSections(
  business: BusinessContent,
  landing: LandingLikeContent,
  config: SectionConfig[] = DEFAULT_SECTIONS,
): SectionKey[] {
  return config
    .filter((s) => s.enabled)
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order || SECTION_ORDER.indexOf(a.key) - SECTION_ORDER.indexOf(b.key))
    .map((s) => s.key)
    .filter((key) => isSectionRenderable(key, business, landing));
}
