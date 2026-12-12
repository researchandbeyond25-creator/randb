import { describe, expect, it } from 'vitest';
import { DEFAULT_PROPS, type SectionProps } from '@/lib/cms/page';
import { applySectionData, diagnoseSection } from '@/lib/content/section-data';
import { resolveSections } from '@/lib/content/sections';
import type { BusinessContent, Product, Project, ProcessStep } from '@/lib/content/types';
import type { LandingData } from '@/lib/types';

/**
 * GP-04A-R FIX-05 — the Page Builder's record choice is obeyed literally.
 *
 * The defect these tests exist to stop coming back: "Featured only" with nothing
 * featured, and a manual list whose ids had all been deleted, silently became "all
 * published". That published records the owner had specifically not chosen, which for
 * a consultancy's project list is a confidentiality problem rather than a cosmetic one.
 *
 * Every assertion here is about a rule being obeyed exactly, or about an empty
 * selection staying empty. The one widening path, `empty_fallback`, is asserted to be
 * off unless explicitly set.
 */

const product = (id: number, isFeatured: boolean, category = 'tools'): Product => ({
  id,
  slug: `p-${id}`,
  name: `Product ${id}`,
  tagline: '',
  description: '',
  category,
  logo: null,
  cover: null,
  gallery: [],
  demoVideo: null,
  features: [],
  benefits: [],
  techStack: [],
  availability: 'available',
  pricingModel: 'custom-quote',
  priceLabel: null,
  ctas: [],
  isFeatured,
});

const project = (id: number, isFeatured: boolean, completedOn: string | null): Project => ({
  id,
  slug: `j-${id}`,
  title: `Project ${id}`,
  summary: '',
  category: 'research',
  categoryLabel: 'Research',
  clientName: null,
  sector: '',
  completedOn,
  cover: null,
  gallery: [],
  video: null,
  techTags: [],
  liveUrl: null,
  results: [],
  resultsVerified: false,
  relatedServiceIds: [],
  isFeatured,
});

const step = (id: number): ProcessStep => ({ id, title: `Step ${id}`, text: `Text ${id}` });

function business(over: Partial<BusinessContent> = {}): BusinessContent {
  return {
    announcement: null,
    capabilities: [],
    serviceCategories: [],
    products: [],
    projects: [],
    caseStudies: [],
    industries: [],
    technologies: [],
    team: [],
    insights: [],
    whyUs: [],
    processSteps: [],
    finalCta: null,
    ...over,
  } as BusinessContent;
}

const landing = (over: Partial<LandingData> = {}) =>
  ({ services: [], testimonials: [], faqs: [], stats: [], aboutText: '', ...over }) as unknown as LandingData;

const props = (over: Partial<SectionProps> = {}): SectionProps => ({ ...DEFAULT_PROPS, ...over });

const ids = (b: BusinessContent) => b.products.map((p) => p.id);

describe('FIX-05 the default is every eligible record', () => {
  it('"all" selects every published record', () => {
    const b = business({ products: [product(1, false), product(2, true)] });
    const out = applySectionData(b, landing(), { products: props({ source: 'all' }) });
    expect(ids(out.business)).toEqual([1, 2]);
  });

  it('empty_fallback is off unless it is explicitly turned on', () => {
    expect(DEFAULT_PROPS.empty_fallback).toBe(false);
    expect(props().empty_fallback).toBe(false);
  });
});

describe('FIX-05 "featured only" means featured only', () => {
  it('selects the featured records and nothing else', () => {
    const b = business({ products: [product(1, false), product(2, true), product(3, true)] });
    const out = applySectionData(b, landing(), { products: props({ source: 'featured' }) });
    expect(ids(out.business)).toEqual([2, 3]);
  });

  it('selects nothing when nothing is featured, instead of widening to all', () => {
    const b = business({ products: [product(1, false), product(2, false)] });
    const out = applySectionData(b, landing(), { products: props({ source: 'featured' }) });
    expect(ids(out.business)).toEqual([]);

    const d = diagnoseSection('products', b, props({ source: 'featured' }));
    expect(d).toMatchObject({ available: 2, selected: 0, empty: true, broadened: false });
  });

  it('widens only when the owner has explicitly asked for a fallback', () => {
    const b = business({ products: [product(1, false), product(2, false)] });
    const p = props({ source: 'featured', empty_fallback: true });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([1, 2]);
    const d = diagnoseSection('products', b, p);
    expect(d).toMatchObject({ empty: false, broadened: true, selected: 2 });
  });
});

describe('FIX-05 "manual selection" means exactly those records, in that order', () => {
  it('keeps the owner order rather than the natural order', () => {
    const b = business({ products: [product(1, false), product(2, false), product(3, false)] });
    const out = applySectionData(b, landing(), { products: props({ source: 'manual', manual_ids: [3, 1] }) });
    expect(ids(out.business)).toEqual([3, 1]);
  });

  it('drops ids that no longer resolve, and names them, without substituting others', () => {
    const b = business({ products: [product(1, false), product(2, false)] });
    const p = props({ source: 'manual', manual_ids: [2, 99, 1234] });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([2]);
    expect(diagnoseSection('products', b, p)).toMatchObject({
      selected: 1,
      missingIds: [99, 1234],
      empty: false,
    });
  });

  it('selects nothing when every listed id has been deleted', () => {
    const b = business({ products: [product(1, false), product(2, false)] });
    const p = props({ source: 'manual', manual_ids: [77, 88] });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([]);
    expect(diagnoseSection('products', b, p)).toMatchObject({
      selected: 0,
      empty: true,
      broadened: false,
      missingIds: [77, 88],
    });
  });

  it('selects nothing when no ids are listed at all', () => {
    const b = business({ products: [product(1, true), product(2, true)] });
    const p = props({ source: 'manual', manual_ids: [] });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([]);
    expect(diagnoseSection('products', b, p)).toMatchObject({ empty: true, selected: 0 });
  });
});

describe('FIX-05 "category filter" matches that category only', () => {
  it('selects the records carrying the configured category', () => {
    const b = business({
      products: [product(1, false, 'tools'), product(2, false, 'reports'), product(3, false, 'tools')],
    });
    const out = applySectionData(b, landing(), { products: props({ source: 'category', category: 'tools' }) });
    expect(ids(out.business)).toEqual([1, 3]);
  });

  it('selects nothing for a category no record carries, and reports which exist', () => {
    const b = business({ products: [product(1, false, 'tools'), product(2, false, 'reports')] });
    const p = props({ source: 'category', category: 'nothing-has-this' });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([]);
    expect(diagnoseSection('products', b, p)).toMatchObject({
      empty: true,
      unknownCategory: 'nothing-has-this',
      categories: ['reports', 'tools'],
    });
  });

  it('selects nothing when the category is left blank', () => {
    const b = business({ products: [product(1, false, 'tools')] });
    const p = props({ source: 'category', category: '   ' });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([]);
    expect(diagnoseSection('products', b, p)).toMatchObject({ empty: true, unknownCategory: null });
  });

  it('matches a category exactly, not case-insensitively or partially', () => {
    const b = business({ products: [product(1, false, 'Tools')] });
    for (const wanted of ['tools', 'TOOLS', 'Tool', 'ools']) {
      const p = props({ source: 'category', category: wanted });
      expect(ids(applySectionData(b, landing(), { products: p }).business), wanted).toEqual([]);
    }
    expect(ids(applySectionData(b, landing(), { products: props({ source: 'category', category: 'Tools' }) }).business)).toEqual([1]);
  });
});

describe('FIX-05 an empty selection hides the public section', () => {
  it('drops a section whose source rule matched nothing', () => {
    const b = business({ products: [product(1, false)] });
    const selected = applySectionData(b, landing(), { products: props({ source: 'featured' }) });
    const visible = resolveSections(selected.business, selected.landing, [
      { key: 'products', enabled: true, sort_order: 1, variant: 'default', structural: false } as never,
    ]);
    expect(visible).toEqual([]);
  });

  it('keeps a section whose source rule matched something', () => {
    const b = business({ products: [product(1, true)] });
    const selected = applySectionData(b, landing(), { products: props({ source: 'featured' }) });
    const visible = resolveSections(selected.business, selected.landing, [
      { key: 'products', enabled: true, sort_order: 1, variant: 'default', structural: false } as never,
    ]);
    expect(visible).toEqual(['products']);
  });
});

describe('FIX-05 limit and order apply after the rule, never instead of it', () => {
  it('limits the records the rule chose rather than topping the list back up', () => {
    const b = business({
      products: [product(1, true), product(2, false), product(3, true), product(4, false)],
    });
    const out = applySectionData(b, landing(), { products: props({ source: 'featured', limit: 3 }) });
    // Two featured records and a limit of three: two records, not three.
    expect(ids(out.business)).toEqual([1, 3]);
  });

  it('reports what the rule chose before the limit cut it', () => {
    const b = business({ products: [product(1, true), product(2, true), product(3, true)] });
    const p = props({ source: 'featured', limit: 2 });
    expect(ids(applySectionData(b, landing(), { products: p }).business)).toEqual([1, 2]);
    expect(diagnoseSection('products', b, p)).toMatchObject({ selected: 3, empty: false });
  });

  it('sorts projects by their own completion date for "newest"', () => {
    const b = business({
      projects: [project(1, true, '2024-01-01'), project(2, true, '2026-05-01'), project(3, true, '2025-01-01')],
    });
    const out = applySectionData(b, landing(), { projects: props({ source: 'featured', sort: 'newest' }) });
    expect(out.business.projects.map((p) => p.id)).toEqual([2, 3, 1]);
  });

  it('leaves the inputs untouched, so a preview and the live page cannot interfere', () => {
    const b = business({ products: [product(1, true), product(2, false)] });
    const before = ids(b);
    applySectionData(b, landing(), { products: props({ source: 'featured' }) });
    applySectionData(b, landing(), { products: props({ source: 'manual', manual_ids: [2] }) });
    expect(ids(b)).toEqual(before);
  });
});

describe('FIX-05 the admin reading and the page rendering cannot disagree', () => {
  it('reports exactly as many records as the renderer returns, for every rule', () => {
    const b = business({
      products: [product(1, true, 'tools'), product(2, false, 'reports'), product(3, true, 'tools')],
    });
    const rules: SectionProps[] = [
      props({ source: 'all' }),
      props({ source: 'featured' }),
      props({ source: 'manual', manual_ids: [2, 999] }),
      props({ source: 'manual', manual_ids: [] }),
      props({ source: 'category', category: 'tools' }),
      props({ source: 'category', category: 'absent' }),
      props({ source: 'featured', empty_fallback: true }),
    ];
    for (const rule of rules) {
      const rendered = applySectionData(b, landing(), { products: rule }).business.products.length;
      const diagnosed = diagnoseSection('products', b, rule);
      expect(diagnosed.selected, JSON.stringify(rule)).toBe(rendered);
      expect(diagnosed.empty, JSON.stringify(rule)).toBe(rendered === 0);
    }
  });

  it('says "no records at all" rather than "your rule matched nothing" when there are none', () => {
    const d = diagnoseSection('products', business({ products: [] }), props({ source: 'featured' }));
    expect(d).toMatchObject({ available: 0, selected: 0, broadened: false });
  });
});

describe('FIX-04 the process section follows its published records', () => {
  it('is hidden with no published steps and shown with some', () => {
    const none = resolveSections(business({ processSteps: [] }), landing(), [
      { key: 'process', enabled: true, sort_order: 1, variant: 'default', structural: false } as never,
    ]);
    expect(none).toEqual([]);

    const some = resolveSections(business({ processSteps: [step(1), step(2)] }), landing(), [
      { key: 'process', enabled: true, sort_order: 1, variant: 'default', structural: false } as never,
    ]);
    expect(some).toEqual(['process']);
  });

  it('stays hidden when the owner switches the section off, whatever it holds', () => {
    const off = resolveSections(business({ processSteps: [step(1)] }), landing(), [
      { key: 'process', enabled: false, sort_order: 1, variant: 'default', structural: false } as never,
    ]);
    expect(off).toEqual([]);
  });
});
