import { describe, expect, it, vi } from 'vitest';
import { policyMetadata, policyPath, policySections } from '@/components/site/PolicyPage';
import { sendMail } from '@/lib/mail';

const SITE = 'https://researchandbeyondbd.com';
const body = (lang: 'bn' | 'en', policy: 'privacy' | 'terms') =>
  policySections(lang, policy).map(([, text]) => text).join('\n');

describe('finalized policy pages', () => {
  it('publishes both languages without draft labels or a noindex rule', () => {
    for (const lang of ['bn', 'en'] as const) {
      for (const policy of ['privacy', 'terms'] as const) {
        const meta = policyMetadata(lang, policy);
        // A draft-only noindex must not survive into the published pages.
        expect(meta.robots).toBeUndefined();
        expect(String(meta.title)).not.toMatch(/draft|খসড়া/i);
        const text = `${String(meta.title)}\n${body(lang, policy)}`;
        expect(text).not.toMatch(/draft|খসড়া/i);
      }
    }
  });

  it('points canonicals and language alternates at the real policy paths', () => {
    vi.stubEnv('SITE_URL', SITE);
    expect(policyPath('bn', 'privacy')).toBe('/privacy');
    expect(policyPath('en', 'terms')).toBe('/en/terms');
    const meta = policyMetadata('en', 'privacy');
    expect(meta.alternates?.canonical).toBe('/en/privacy');
    expect(meta.alternates?.languages).toMatchObject({ bn: '/privacy', en: '/en/privacy' });
    vi.unstubAllEnvs();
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
    expect(body('en', 'privacy')).toMatch(/no analytics, advertising or third-party tracking scripts/i);
    // Attachments stay disabled on the public form, so the policy must not promise them.
    expect(body('en', 'privacy')).toMatch(/accepts no file attachments/i);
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
    vi.stubEnv('SITE_URL', SITE);
    const sitemap = (await import('@/app/sitemap')).default();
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
    vi.unstubAllEnvs();
  });
});

describe('production email configuration', () => {
  it('refuses to silently drop mail in production when SMTP is unconfigured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SMTP_HOST', '');
    await expect(sendMail({ to: 'owner@example.test', subject: 's', html: 'h', text: 't' }))
      .rejects.toThrow(/SMTP is not configured/);
    vi.unstubAllEnvs();
  });
});
