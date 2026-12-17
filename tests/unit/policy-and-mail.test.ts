import { describe, expect, it, vi } from 'vitest';
import { restoreEnv, setEnv } from '../setup/env';
import { policyMetadata, policyPath, policySections } from '@/components/site/PolicyPage';
import { sendMail } from '@/lib/mail';

const SITE = 'https://researchandbeyondbd.com';

type SlugRow = { slug: string; updated: string | null };

// The sitemap asks the CMS which records are published. The resolvers are stubbed here so
// the assertions describe the sitemap's own behaviour rather than whatever happens to be
// in a developer's database, and so this unit test needs no database at all.
const cms = vi.hoisted(() => ({
  products: [] as SlugRow[],
  projects: [] as SlugRow[],
  caseStudies: [] as SlugRow[],
  services: [] as SlugRow[],
  // GP-07.2: a fixed route appears in the sitemap only if its `seo_pages` row says so.
  // These are the eight rows migration 0010 seeds, which is the state a fresh
  // installation is in. Only `seoPages` is replaced; the rest of the SEO resolver still
  // runs, so the policy assertions above keep testing the real fallback behaviour.
  managed: [
    { path: '/', in_sitemap: true, noindex: false, sitemap_priority: 1 },
    { path: '/services', in_sitemap: true, noindex: false, sitemap_priority: 0.9 },
    { path: '/products', in_sitemap: true, noindex: false, sitemap_priority: 0.8 },
    { path: '/projects', in_sitemap: true, noindex: false, sitemap_priority: 0.8 },
    { path: '/case-studies', in_sitemap: true, noindex: false, sitemap_priority: 0.8 },
    { path: '/privacy', in_sitemap: true, noindex: false, sitemap_priority: 0.3 },
    { path: '/terms', in_sitemap: true, noindex: false, sitemap_priority: 0.3 },
    { path: '/cookies', in_sitemap: true, noindex: false, sitemap_priority: 0.3 },
  ] as { path: string; in_sitemap: boolean; noindex: boolean; sitemap_priority: number }[],
}));

vi.mock('@/lib/seo/resolve', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/seo/resolve')>()),
  seoPages: async () => cms.managed,
}));

vi.mock('@/lib/cms/resolve', () => ({
  publishedSlugs: async (table: 'products' | 'projects' | 'case_studies') =>
    table === 'products' ? cms.products : table === 'projects' ? cms.projects : cms.caseStudies,
  publishedServiceSlugs: async () => cms.services,
}));

/** A fresh sitemap, because the module is cached once imported. */
async function loadSitemap() {
  vi.resetModules();
  return (await import('@/app/sitemap')).default();
}
const body = (lang: 'bn' | 'en', policy: 'privacy' | 'terms') =>
  policySections(lang, policy).map(([, text]) => text).join('\n');

describe('finalized policy pages', () => {
  // `policyMetadata` became async in GP-07.2: it reads the owner's per-route SEO overrides
  // and the site defaults. With no database reachable it falls back to the shipped values,
  // which is what these assertions check.
  it('publishes both languages without draft labels or a noindex rule', async () => {
    for (const lang of ['bn', 'en'] as const) {
      for (const policy of ['privacy', 'terms'] as const) {
        const meta = await policyMetadata(lang, policy);
        // A draft-only noindex must not survive into the published pages.
        expect(meta.robots).toBeUndefined();
        expect(String(meta.title)).not.toMatch(/draft|খসড়া/i);
        const text = `${String(meta.title)}\n${body(lang, policy)}`;
        expect(text).not.toMatch(/draft|খসড়া/i);
      }
    }
  });

  it('points canonicals and language alternates at the real policy paths', async () => {
    setEnv('SITE_URL', SITE);
    expect(policyPath('bn', 'privacy')).toBe('/privacy');
    expect(policyPath('en', 'terms')).toBe('/en/terms');
    const meta = await policyMetadata('en', 'privacy');
    expect(meta.alternates?.canonical).toBe('/en/privacy');
    expect(meta.alternates?.languages).toMatchObject({ bn: '/privacy', en: '/en/privacy' });
    restoreEnv();
  });

  it('states the approved retention rules and that enforcement is manual', () => {
    expect(body('en', 'privacy')).toContain('12 months');
    expect(body('bn', 'privacy')).toContain('১২ মাস');
    // The approved policy must not be presented as an automated technical guarantee.
    expect(body('en', 'privacy')).toMatch(/not enforced automatically/i);
    expect(body('en', 'privacy')).toMatch(/applicable legal requirements/i);
    expect(body('bn', 'privacy')).toMatch(/স্বয়ংক্রিয়ভাবে কার্যকর হয় না/);
  });

  it('describes the response time as expected, never as a guaranteed service level', () => {
    for (const lang of ['en', 'bn'] as const) {
      const text = `${body(lang, 'privacy')}\n${body(lang, 'terms')}`;
      expect(text).toMatch(lang === 'en' ? /24\/7/ : /২৪ ঘণ্টা/);
      expect(text).toMatch(lang === 'en' ? /not a guaranteed service level/i : /নিশ্চিত সেবা-স্তরের প্রতিশ্রুতি নয়/);
    }
    expect(body('en', 'terms')).not.toMatch(/\bSLA\b|guarantee(d)? (a )?(reply|response)/i);
  });

  it('keeps the approved commercial and integrity rules', () => {
    const terms = body('en', 'terms');
    expect(terms).toMatch(/based on the approved quotation/i);
    expect(terms).toMatch(/advance is required.*individual project agreement/i);
    expect(terms).toMatch(/refunds follow the agreed project terms/i);
    expect(terms).toMatch(/do not fabricate or falsify/i);
    expect(terms).toMatch(/kept confidential/i);
    expect(terms).toMatch(/takes no online payments/i);
  });

  it('claims no tracking technology the site does not run, and no unearned credentials', () => {
    for (const lang of ['bn', 'en'] as const) {
      const text = `${body(lang, 'privacy')}\n${body(lang, 'terms')}`;
      expect(text).not.toMatch(/GDPR|CCPA|ISO ?27001|SOC ?2|HIPAA|certified|registration number/i);
      expect(text).not.toMatch(/Google Analytics|Meta Pixel|gtag|cookie banner/i);
    }
    // GP-06 replaced "nothing is loaded at all" with the statement that is true once optional
    // tracking exists but stays switched off: nothing optional runs without permission, and no
    // advertising platform is connected. The disclosure must keep both halves.
    expect(body('en', 'privacy')).toMatch(/Nothing beyond the strictly necessary runs without your permission/i);
    expect(body('en', 'privacy')).toMatch(/no visitor identifier is created and nothing is sent to any third party/i);
    expect(body('en', 'privacy')).toMatch(/No advertising platform connection is switched on at present/i);
    // Attachments stay disabled on the public form, so the policy must not promise them.
    expect(body('en', 'privacy')).toMatch(/accepts no file attachments/i);
  });

  /**
   * GP-05 started storing the five campaign parameters, the referring host and two page
   * paths with each inquiry. Storing them without saying so would be the dishonest half of
   * attribution, so the disclosure is asserted here rather than left to a reviewer to
   * notice — and so is the boundary around it, because "we keep this" and "we track you"
   * are different claims and only the first is true.
   */
  it('discloses what GP-05 stores about where a lead came from, and the limits on it', () => {
    const privacy = body('en', 'privacy');
    expect(privacy).toMatch(/utm parameters, those five values are stored with your inquiry/i);
    expect(privacy).toMatch(/the name of the referring site/i);
    // Lead-level campaign fields need no cookie, which is what makes them independent of the
    // optional visitor tracking GP-06 added.
    expect(privacy).toMatch(/no cookie is set for that/i);
    // The IP line must stay a rate-limiting statement, never an identity one.
    expect(privacy).toMatch(/never as your identity/i);

    const bn = body('bn', 'privacy');
    expect(bn).toMatch(/utm প্যারামিটারসহ/);
    expect(bn).toMatch(/কোনো দর্শনার্থী শনাক্তকারী তৈরি হয় না/);
    expect(bn).toMatch(/কোনো বিজ্ঞাপন প্ল্যাটফর্মের সংযোগ চালু করা নেই/);
    expect(bn).toMatch(/এর জন্য কোনো কুকি বসে না/);
  });

  it('declares the real hosting, database, storage and email processors', () => {
    const privacy = body('en', 'privacy');
    expect(privacy).toMatch(/Hostinger managed hosting in India/);
    expect(privacy).toMatch(/Aiven-managed PostgreSQL database in Singapore over a verified TLS connection/);
    expect(privacy).toMatch(/private Cloudflare R2 bucket/i);
    expect(privacy).toMatch(/outside Bangladesh/);
  });
});

describe('policy pages in the sitemap', () => {
  it('lists every policy page with its language alternates', async () => {
    setEnv('SITE_URL', SITE);
    const sitemap = await loadSitemap();
    const urls = sitemap.map((entry) => entry.url);
    for (const path of ['/privacy', '/en/privacy', '/terms', '/en/terms']) {
      expect(urls).toContain(SITE + path);
    }
    expect(urls).toContain(SITE + '/');
    expect(urls).toContain(SITE + '/en');
    const privacy = sitemap.find((entry) => entry.url === SITE + '/en/privacy');
    expect(privacy?.alternates?.languages).toMatchObject({
      bn: SITE + '/privacy', en: SITE + '/en/privacy',
    });
    restoreEnv();
  });
});

describe('CMS records in the sitemap', () => {
  it('omits a collection entirely while it has no published records', async () => {
    setEnv('SITE_URL', SITE);
    cms.products = [];
    cms.projects = [];
    cms.caseStudies = [];
    cms.services = [];
    const urls = (await loadSitemap()).map((entry) => entry.url);
    // An empty collection page would be a promise of content that does not exist.
    for (const path of ['/products', '/projects', '/case-studies', '/services']) {
      expect(urls).not.toContain(SITE + path);
      expect(urls).not.toContain(SITE + '/en' + path);
    }
    restoreEnv();
  });

  it('drops a route the owner has taken out of the sitemap', async () => {
    setEnv('SITE_URL', SITE);
    cms.products = [{ slug: 'atlas', updated: null }];
    cms.projects = [];
    cms.caseStudies = [];
    cms.services = [];
    cms.managed = cms.managed.map((row) =>
      row.path === '/products' ? { ...row, in_sitemap: false } : row,
    );
    const urls = (await loadSitemap()).map((entry) => entry.url);
    expect(urls).not.toContain(SITE + '/products');
    // The detail pages go with it: listing them under a collection the owner removed
    // would defeat the decision.
    expect(urls).not.toContain(SITE + '/products/atlas');
    cms.managed = cms.managed.map((row) => (row.path === '/products' ? { ...row, in_sitemap: true } : row));
    restoreEnv();
  });

  it('drops a route the owner marked as hidden from search engines', async () => {
    setEnv('SITE_URL', SITE);
    cms.managed = cms.managed.map((row) => (row.path === '/privacy' ? { ...row, noindex: true } : row));
    const urls = (await loadSitemap()).map((entry) => entry.url);
    // A page that sends noindex and appears in the sitemap says two different things.
    expect(urls).not.toContain(SITE + '/privacy');
    expect(urls).not.toContain(SITE + '/en/privacy');
    cms.managed = cms.managed.map((row) => (row.path === '/privacy' ? { ...row, noindex: false } : row));
    restoreEnv();
  });

  it('takes each route\'s priority from its row rather than from this file', async () => {
    setEnv('SITE_URL', SITE);
    cms.managed = cms.managed.map((row) => (row.path === '/terms' ? { ...row, sitemap_priority: 0.6 } : row));
    const sitemap = await loadSitemap();
    expect(sitemap.find((entry) => entry.url === SITE + '/terms')?.priority).toBe(0.6);
    // The English form sits one step below its Bangla original, as every pair does.
    expect(sitemap.find((entry) => entry.url === SITE + '/en/terms')?.priority).toBe(0.5);
    cms.managed = cms.managed.map((row) => (row.path === '/terms' ? { ...row, sitemap_priority: 0.3 } : row));
    restoreEnv();
  });

  it('lists published records in both languages and nothing else', async () => {
    setEnv('SITE_URL', SITE);
    cms.products = [{ slug: 'atlas', updated: '2026-01-02T00:00:00.000Z' }];
    cms.projects = [{ slug: 'panel-rebuild', updated: null }];
    cms.caseStudies = [{ slug: 'survey-redesign', updated: null }];
    cms.services = [{ slug: 'market-research', updated: null }];
    const sitemap = await loadSitemap();
    const urls = sitemap.map((entry) => entry.url);
    for (const path of [
      '/products', '/products/atlas',
      '/projects', '/projects/panel-rebuild',
      '/case-studies', '/case-studies/survey-redesign',
      '/services', '/services/market-research',
    ]) {
      expect(urls).toContain(SITE + path);
      expect(urls).toContain(SITE + '/en' + path);
    }
    // A record the resolvers did not return — a draft, an archived record, or one the owner
    // marked as hidden from search engines — has no entry at all.
    expect(urls.some((url) => url.includes('/products/unpublished'))).toBe(false);

    const product = sitemap.find((entry) => entry.url === SITE + '/products/atlas');
    expect(product?.alternates?.languages).toMatchObject({
      bn: SITE + '/products/atlas', en: SITE + '/en/products/atlas',
    });
    expect(product?.lastModified).toBe('2026-01-02T00:00:00.000Z');
    // No invented timestamp where the record has none.
    const project = sitemap.find((entry) => entry.url === SITE + '/projects/panel-rebuild');
    expect(project?.lastModified).toBeUndefined();
    restoreEnv();
  });
});

describe('production email configuration', () => {
  it('refuses to silently drop mail in production when SMTP is unconfigured', async () => {
    setEnv('NODE_ENV', 'production');
    setEnv('SMTP_HOST', '');
    await expect(sendMail({ to: 'owner@example.test', subject: 's', html: 'h', text: 't' }))
      .rejects.toThrow(/SMTP is not configured/);
    restoreEnv();
  });
});
