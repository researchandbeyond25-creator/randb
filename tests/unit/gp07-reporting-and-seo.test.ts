import { afterEach, describe, expect, it } from 'vitest';
import { restoreEnv, setEnv } from '../setup/env';
import {
  MAX_RANGE_DAYS,
  addDays,
  businessToday,
  daysBetween,
  describeRange,
  isDateString,
  presetRange,
  previousRange,
  rangeClause,
  resolveRange,
} from '@/lib/bi/range';
import { breadcrumbLd, jsonLdScript, organizationLd, serviceLd, webSiteLd } from '@/lib/seo/structured-data';
import { languagePaths, metadataFrom } from '@/lib/seo/metadata';
import type { ResolvedSeo } from '@/lib/seo/resolve';
import type { SeoDefaults } from '@/lib/seo/resolve';

/**
 * GP-07.1 and GP-07.2 — the two pieces of these packages that are pure functions, and
 * therefore the two where a wrong answer is a silent wrong answer: a report's date
 * boundaries, and what the site asserts about itself to a search engine.
 */

describe('reporting ranges', () => {
  it('reads today in Asia/Dhaka, not in the server timezone', () => {
    // 2026-03-01T19:30Z is already 2026-03-02 in Dhaka (UTC+6).
    expect(businessToday(new Date('2026-03-01T19:30:00Z'))).toBe('2026-03-02');
    // And 2026-03-01T17:00Z is still the 1st.
    expect(businessToday(new Date('2026-03-01T17:00:00Z'))).toBe('2026-03-01');
  });

  it('counts calendar days inclusively at both ends', () => {
    expect(daysBetween('2026-03-01', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-03-01', '2026-03-07')).toBe(7);
    // Across a month boundary and a leap day.
    expect(daysBetween('2024-02-27', '2024-03-01')).toBe(4);
  });

  it('adds days without timezone drift', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('rejects a date that looks like one but is not', () => {
    expect(isDateString('2026-02-30')).toBe(false);
    expect(isDateString('2026-13-01')).toBe(false);
    expect(isDateString('26-01-01')).toBe(false);
    expect(isDateString('2026-01-01')).toBe(true);
  });

  it('builds each preset against a fixed today', () => {
    const today = '2026-03-15';
    expect(presetRange('today', today)).toMatchObject({ from: today, to: today, days: 1 });
    expect(presetRange('7d', today)).toMatchObject({ from: '2026-03-09', to: today, days: 7 });
    expect(presetRange('30d', today)).toMatchObject({ from: '2026-02-14', to: today, days: 30 });
    expect(presetRange('month', today)).toMatchObject({ from: '2026-03-01', to: today, days: 15 });
    expect(presetRange('last_month', today)).toMatchObject({ from: '2026-02-01', to: '2026-02-28', days: 28 });
  });

  it('compares against the same number of days immediately before', () => {
    const range = presetRange('7d', '2026-03-15');
    const previous = previousRange(range);
    expect(previous).toMatchObject({ from: '2026-03-02', to: '2026-03-08', days: 7 });
    // No overlap with the current range, and no gap either.
    expect(addDays(previous.to, 1)).toBe(range.from);
  });

  it('always resolves something from a hand-edited query string', () => {
    const today = '2026-03-15';
    expect(resolveRange({ preset: 'nonsense' }, today)).toMatchObject({ days: 30 });
    expect(resolveRange({ from: 'yesterday', to: 'today' }, today)).toMatchObject({ days: 30 });
    // A reversed pair is swapped rather than refused.
    expect(resolveRange({ from: '2026-03-10', to: '2026-03-01' }, today)).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-10',
    });
  });

  it('trims an over-long span rather than running an unbounded query', () => {
    const range = resolveRange({ from: '2000-01-01', to: '2026-03-15' }, '2026-03-15');
    expect(range.days).toBe(MAX_RANGE_DAYS);
    expect(range.to).toBe('2026-03-15');
  });

  it('writes a half-open SQL interval in business time', () => {
    const clause = rangeClause(presetRange('today', '2026-03-15'), 'i.created_at', 3);
    expect(clause.sql).toContain('i.created_at >= ($3::date AT TIME ZONE');
    expect(clause.sql).toContain("i.created_at < (($4::date + 1) AT TIME ZONE");
    expect(clause.sql).toContain('Asia/Dhaka');
    expect(clause.values).toEqual(['2026-03-15', '2026-03-15']);
  });

  it('describes a range with its actual dates', () => {
    expect(describeRange(presetRange('today', '2026-03-15'))).toBe('2026-03-15');
    expect(describeRange(presetRange('7d', '2026-03-15'))).toBe('2026-03-09 to 2026-03-15 (7 days)');
  });
});

const DEFAULTS: SeoDefaults = {
  titleSuffix: ' — Research & Beyond',
  description: 'Research consultancy.',
  ogMediaId: null,
  organizationName: 'Research & Beyond',
  organizationLegalName: '',
  organizationEmail: '',
  organizationPhone: '',
  organizationArea: 'Bangladesh',
  sameAs: ['https://example.com/profile', 'http://insecure.example.com', 'javascript:alert(1)'],
  structuredDataEnabled: true,
};

const RESOLVED: ResolvedSeo = {
  title: 'A page',
  fullTitle: 'A page — Research & Beyond',
  description: 'About it.',
  canonicalPath: '/services',
  ogTitle: 'A page',
  ogDescription: 'About it.',
  ogImagePath: null,
  ogImageAlt: '',
  noindex: false,
  nofollow: false,
  sources: { title: 'route', description: 'route', canonical: 'route', ogImage: 'none', robots: 'default' },
};

describe('structured data', () => {
  const origin = 'https://example.org';

  it('emits nothing at all when the owner has turned it off', () => {
    const off = { ...DEFAULTS, structuredDataEnabled: false };
    expect(organizationLd(off, origin)).toBeNull();
    expect(webSiteLd(off, origin)).toBeNull();
    expect(serviceLd({ defaults: off, origin, name: 'X', path: '/services/x' })).toBeNull();
    expect(jsonLdScript([null, null])).toBeNull();
  });

  it('keeps only https profile links', () => {
    const org = organizationLd(DEFAULTS, origin);
    expect(org?.sameAs).toEqual(['https://example.com/profile']);
  });

  it('asserts nothing the business has not verified', () => {
    const documents = [
      organizationLd(DEFAULTS, origin),
      webSiteLd(DEFAULTS, origin),
      serviceLd({ defaults: DEFAULTS, origin, name: 'Analysis', description: 'd', path: '/services/analysis' }),
    ];
    const json = JSON.stringify(documents);
    for (const forbidden of [
      'aggregateRating',
      'AggregateRating',
      'review',
      'Review',
      'ratingValue',
      'offers',
      'Offer',
      'price',
      'priceRange',
      'award',
      'PostalAddress',
      'streetAddress',
      'hasCredential',
      'founder',
      'numberOfEmployees',
    ]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it('omits an empty field rather than emitting an empty string', () => {
    const org = organizationLd(DEFAULTS, origin);
    expect(org).not.toHaveProperty('legalName');
    expect(org).not.toHaveProperty('email');
    expect(org).not.toHaveProperty('telephone');
  });

  it('refuses a breadcrumb trail of fewer than two steps', () => {
    expect(breadcrumbLd(origin, [{ name: 'Home', path: '/' }])).toBeNull();
    expect(breadcrumbLd(origin, [])).toBeNull();
    const trail = breadcrumbLd(origin, [
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/services' },
    ]);
    expect(trail).not.toBeNull();
  });

  it('numbers breadcrumb positions from one and prefixes the origin', () => {
    const trail = breadcrumbLd(origin, [
      { name: 'Home', path: '/en' },
      { name: 'Services', path: '/en/services' },
      { name: 'Analysis', path: '/en/services/analysis' },
    ]) as unknown as { itemListElement: { position: number; item: string }[] };
    expect(trail.itemListElement.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(trail.itemListElement[2].item).toBe('https://example.org/en/services/analysis');
  });

  it('cannot produce a closing script tag', () => {
    const json = jsonLdScript([
      organizationLd({ ...DEFAULTS, organizationName: 'A</script><script>alert(1)</script>' }, origin),
    ]);
    expect(json).not.toContain('</script');
    expect(json).not.toContain('<');
    expect(json).not.toContain('>');
    // Still valid JSON, and the escape round-trips.
    expect(JSON.parse(json!).name).toBe('A</script><script>alert(1)</script>');
  });

  it('serialises one document bare and several as an array', () => {
    const one = jsonLdScript([organizationLd(DEFAULTS, origin)]);
    expect(JSON.parse(one!)['@type']).toBe('Organization');
    const many = jsonLdScript([organizationLd(DEFAULTS, origin), webSiteLd(DEFAULTS, origin)]);
    expect(Array.isArray(JSON.parse(many!))).toBe(true);
  });
});

describe('language alternates', () => {
  // The alternates block is emitted only when an origin is configured, because a language
  // alternate without an absolute URL is not usable by a crawler.
  afterEach(() => { restoreEnv(); });

  it('omits the alternates entirely when no site URL is configured', () => {
    setEnv('SITE_URL', '');
    expect(metadataFrom(RESOLVED, 'bn', '/services').alternates).toBeUndefined();
  });

  it('maps a Bangla path to both languages', () => {
    expect(languagePaths('/')).toEqual({ bn: '/', en: '/en' });
    expect(languagePaths('/services')).toEqual({ bn: '/services', en: '/en/services' });
    expect(languagePaths('/services/x')).toEqual({ bn: '/services/x', en: '/en/services/x' });
  });

  it('always declares bn, en and x-default, with Bangla as the default', () => {
    setEnv('SITE_URL', 'https://example.org/');
    const metadata = metadataFrom(RESOLVED, 'en', '/services');
    const languages = metadata.alternates?.languages as Record<string, string>;
    expect(Object.keys(languages).sort()).toEqual(['bn', 'en', 'x-default']);
    expect(languages['x-default']).toBe(languages.bn);
  });

  it('emits robots only when it restricts something', () => {
    const base: ResolvedSeo = {
      title: 'A page',
      fullTitle: 'A page',
      description: '',
      canonicalPath: '/x',
      ogTitle: '',
      ogDescription: '',
      ogImagePath: null,
      ogImageAlt: '',
      noindex: false,
      nofollow: false,
      sources: { title: 'route', description: 'none', canonical: 'route', ogImage: 'none', robots: 'default' },
    };
    expect(metadataFrom(base, 'bn', '/x').robots).toBeUndefined();
    expect(metadataFrom({ ...base, noindex: true }, 'bn', '/x').robots).toMatchObject({ index: false });
    expect(metadataFrom({ ...base, nofollow: true }, 'bn', '/x').robots).toMatchObject({ follow: false });
  });
});
