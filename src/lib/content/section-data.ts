import type { SectionProps } from '../cms/page';
import type { BusinessContent } from './types';
import type { LandingData } from '../types';

/**
 * GP-04 — the Page Builder's data-source properties.
 *
 * "Show 6 products, featured first" is not a styling choice: it changes which records
 * reach the component. Doing it here, before rendering, keeps the components free of
 * selection logic and means one rule applies the same way to every collection.
 *
 * Sorting by "newest" uses each record's own date where it has one (a project's
 * completion date) and otherwise its id, which rises with creation. That is stated in
 * the admin as "most recently added" rather than implying a publication date the
 * record does not carry.
 *
 * GP-04A — the source rule is now obeyed literally.
 *
 * It used to widen itself: "featured only" with nothing featured, or a manual list
 * whose ids had all been deleted, quietly became "all published". The intention was to
 * save the owner from a vanished section, but the effect was the opposite of a
 * selection — it published records the owner had specifically not chosen, and it did so
 * silently, so nothing on the page or in the admin said that the choice had been
 * discarded. Confidentiality makes that worse than a gap: a project held back from the
 * homepage could reappear in it because someone un-featured something else.
 *
 * So an empty selection now stays empty. `resolveSections` already drops a section with
 * no content, so the public page hides it rather than printing a heading over nothing,
 * and the section's admin screen says which records are missing and why. An owner who
 * genuinely wants the old behaviour can turn on `empty_fallback`, which is off until
 * they do.
 *
 * The admin screen and both renderers call the same function, so the warning an owner
 * reads and the records a visitor sees can never disagree.
 */

type HasId = { id: number };
type HasFeatured = HasId & { isFeatured: boolean };

/** What a source rule did, in enough detail for the admin to explain it. */
export type SourceDiagnosis = {
  /** Eligible records the section had to choose from, before the rule was applied. */
  available: number;
  /** How many the rule selected, before any limit. */
  selected: number;
  /** The rule matched nothing and no fallback was configured: the section is hidden. */
  empty: boolean;
  /** `empty_fallback` widened an empty selection back to every eligible record. */
  broadened: boolean;
  /** Listed record numbers that no longer match an eligible record. */
  missingIds: number[];
  /** A requested category that no eligible record carries, if any. */
  unknownCategory: string | null;
  /** The categories the eligible records actually carry. */
  categories: string[];
};

const EMPTY_DIAGNOSIS: SourceDiagnosis = {
  available: 0,
  selected: 0,
  empty: false,
  broadened: false,
  missingIds: [],
  unknownCategory: null,
  categories: [],
};

/**
 * Case studies carry no category, so a category rule stored against that section
 * matches nothing and hides it. That is the honest outcome: the control is not offered
 * there (`SECTION_CAPABILITIES` withholds `category`), so the only way to reach it is
 * to write the value straight into the database, and silently showing everything
 * instead would be the very broadening this function exists to prevent.
 */
function categoryOf(item: unknown): string | null {
  const value = (item as { category?: unknown }).category;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function selectBySource<T extends HasFeatured>(
  items: T[],
  props: SectionProps,
  newest?: (a: T, b: T) => number,
): { items: T[]; diagnosis: SourceDiagnosis } {
  const available = items.length;
  const categories = [...new Set(items.map(categoryOf).filter((c): c is string => c !== null))].sort();

  let missingIds: number[] = [];
  let unknownCategory: string | null = null;
  let chosen: T[];

  switch (props.source) {
    case 'featured':
      chosen = items.filter((i) => i.isFeatured);
      break;
    case 'manual': {
      // The owner's order is the point of a manual list, so the listed order is kept
      // and ids that no longer resolve are reported rather than passed over in silence.
      const byId = new Map(items.map((i) => [i.id, i]));
      chosen = props.manual_ids.map((id) => byId.get(id)).filter((i): i is T => i !== undefined);
      missingIds = props.manual_ids.filter((id) => !byId.has(id));
      break;
    }
    case 'category': {
      const wanted = props.category.trim();
      chosen = wanted ? items.filter((i) => categoryOf(i) === wanted) : [];
      if (wanted && !categories.includes(wanted)) unknownCategory = wanted;
      break;
    }
    default:
      chosen = items;
  }

  const starved = chosen.length === 0;
  const broadened = starved && props.empty_fallback && available > 0;
  if (broadened) chosen = items;

  let out = chosen;
  if (props.sort === 'newest') out = [...out].sort(newest ?? ((a, b) => b.id - a.id));
  if (props.limit > 0) out = out.slice(0, props.limit);

  return {
    items: out,
    diagnosis: {
      available,
      selected: chosen.length,
      empty: starved && !broadened,
      broadened,
      missingIds,
      unknownCategory,
      categories,
    },
  };
}

function selectList<T extends HasFeatured>(
  items: T[],
  props: SectionProps,
  newest?: (a: T, b: T) => number,
): T[] {
  return selectBySource(items, props, newest).items;
}

/** A plain list with no featured flag: limit and "newest" only. */
function selectPlain<T extends HasId>(items: T[], props: SectionProps): T[] {
  let out = items;
  if (props.sort === 'newest') out = [...out].sort((a, b) => b.id - a.id);
  if (props.limit > 0) out = out.slice(0, props.limit);
  return out;
}

export type SectionPropsByKey = Partial<Record<string, SectionProps>>;

/** The comparator each collection uses for "most recently added first". */
const NEWEST_PROJECT = (a: { completedOn?: string | null }, b: { completedOn?: string | null }) =>
  (b.completedOn ?? '').localeCompare(a.completedOn ?? '');

/**
 * Applies every section's data-source properties to the content bundle.
 *
 * Returns new objects; the inputs are untouched, so a preview and the live page can be
 * resolved from the same loaded data without one affecting the other.
 */
export function applySectionData(
  business: BusinessContent,
  landing: LandingData,
  props: SectionPropsByKey,
): { business: BusinessContent; landing: LandingData } {
  const of = (key: string) => props[key];

  const products = of('products');
  const projects = of('projects');
  const caseStudies = of('case-studies');
  const industries = of('industries');
  const technology = of('technology');
  const insights = of('insights');
  const services = of('services');
  const testimonials = of('testimonials');
  const faq = of('faq');

  const nextBusiness: BusinessContent = {
    ...business,
    products: products ? selectList(business.products, products) : business.products,
    projects: projects ? selectList(business.projects, projects, NEWEST_PROJECT) : business.projects,
    caseStudies: caseStudies ? selectList(business.caseStudies, caseStudies) : business.caseStudies,
    industries: industries ? selectPlain(business.industries, industries) : business.industries,
    technologies: technology ? selectPlain(business.technologies, technology) : business.technologies,
    insights: insights ? selectPlain(business.insights, insights) : business.insights,
  };

  const nextLanding: LandingData = {
    ...landing,
    services: services ? selectPlain(landing.services, services) : landing.services,
    testimonials: testimonials ? selectPlain(landing.testimonials, testimonials) : landing.testimonials,
    faqs: faq ? selectPlain(landing.faqs, faq) : landing.faqs,
  };

  return { business: nextBusiness, landing: nextLanding };
}

/**
 * What the given source rule would do to one section, for the admin to display.
 *
 * Deliberately the same code path the page renders through, so the warning an owner
 * reads on the section screen describes the records a visitor will actually get. Pass
 * the published bundle to describe the live page.
 */
export function diagnoseSection(
  key: string,
  business: BusinessContent,
  props: SectionProps,
): SourceDiagnosis {
  switch (key) {
    case 'products':
      return selectBySource(business.products, props).diagnosis;
    case 'projects':
      return selectBySource(business.projects, props, NEWEST_PROJECT).diagnosis;
    case 'case-studies':
      return selectBySource(business.caseStudies, props).diagnosis;
    default:
      return EMPTY_DIAGNOSIS;
  }
}
