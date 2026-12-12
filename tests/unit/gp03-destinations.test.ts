import { describe, expect, it } from 'vitest';
import {
  decodeDestination,
  describeDestination,
  destinationHref,
  encodeDestination,
  isExternalHref,
  validateDestination,
  validateExternalUrl,
  validateWhatsApp,
  type Destination,
} from '@/lib/content/destinations';

/**
 * GP-03 — the destination picker's safety rules.
 *
 * The picker is the only way a CTA gets a link, so these rules are the boundary
 * between the admin and an unsafe href on the public site. They are tested directly
 * rather than through the UI.
 */

describe('external URL validation', () => {
  const unsafe = [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
  ];

  for (const url of unsafe) {
    it(`rejects ${url.slice(0, 24)}`, () => {
      expect(validateExternalUrl(url).ok).toBe(false);
    });
  }

  it('rejects a protocol-relative address', () => {
    const result = validateExternalUrl('//evil.example.com/path');
    expect(result.ok).toBe(false);
  });

  it('rejects http, pointing at https instead', () => {
    const result = validateExternalUrl('http://example.com');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('https://');
  });

  it('rejects a malformed address', () => {
    expect(validateExternalUrl('not a url').ok).toBe(false);
    expect(validateExternalUrl('https://nodot').ok).toBe(false);
    expect(validateExternalUrl('   ').ok).toBe(false);
  });

  it('accepts https, mailto and tel', () => {
    expect(validateExternalUrl('https://example.com/a?b=c').ok).toBe(true);
    expect(validateExternalUrl('mailto:hello@example.com').ok).toBe(true);
    expect(validateExternalUrl('tel:+8801700000000').ok).toBe(true);
  });
});

describe('WhatsApp validation', () => {
  it('strips formatting and keeps the digits', () => {
    const result = validateWhatsApp('+880 17-00 000000');
    expect(result.ok).toBe(true);
    if (result.ok && result.value.kind === 'whatsapp') expect(result.value.phone).toBe('8801700000000');
  });

  it('rejects a number that is too short or too long', () => {
    expect(validateWhatsApp('12345').ok).toBe(false);
    expect(validateWhatsApp('1234567890123456').ok).toBe(false);
  });

  it('encodes the prefilled message into the href', () => {
    const href = destinationHref({ kind: 'whatsapp', phone: '8801700000000', message: 'Hi there' }, 'en');
    expect(href).toBe('https://wa.me/8801700000000?text=Hi%20there');
  });
});

describe('routes that do not exist cannot be chosen', () => {
  it('rejects an insight detail destination while the route is unbuilt', () => {
    // GP-04 built the product, project and case-study detail routes, so they are now
    // choosable. Insights are deferred to GP-18, and DETAIL_ROUTES still says so.
    const result = validateDestination({ kind: 'detail', entity: 'insight', slug: 'anything' });
    expect(result.ok).toBe(false);
  });

  it('accepts the detail routes GP-04 built', () => {
    for (const entity of ['product', 'project', 'case-study'] as const) {
      expect(validateDestination({ kind: 'detail', entity, slug: 'anything' }).ok).toBe(true);
    }
  });

  it('rejects an unknown static page', () => {
    expect(validateDestination({ kind: 'page', path: '/does-not-exist' }).ok).toBe(false);
  });

  it('accepts the pages that do exist', () => {
    for (const path of ['/', '/services', '/products', '/projects', '/case-studies', '/privacy', '/terms']) {
      expect(validateDestination({ kind: 'page', path }).ok).toBe(true);
    }
  });

  it('resolves an invalid destination to null rather than a dead link', () => {
    // GP-04 built the product, project and case-study routes, so the entity that still
    // has none is the one that must resolve to null.
    expect(destinationHref({ kind: 'detail', entity: 'insight', slug: 'x' }, 'bn')).toBeNull();
    expect(destinationHref({ kind: 'external', url: 'javascript:alert(1)' }, 'en')).toBeNull();
  });
});

describe('language-aware hrefs', () => {
  const cases: [Destination, string | null, string | null][] = [
    [{ kind: 'page', path: '/' }, '/', '/en'],
    [{ kind: 'page', path: '/privacy' }, '/privacy', '/en/privacy'],
    [{ kind: 'anchor', section: 'services' }, '/#services', '/en#services'],
    // The consultation form's element is #inquiry and the testimonials band is
    // #reviews; both ids predate the section registry, so the key is mapped to the id
    // rather than assumed to equal it.
    [{ kind: 'consultation' }, '/#inquiry', '/en#inquiry'],
    [{ kind: 'anchor', section: 'consultation' }, '/#inquiry', '/en#inquiry'],
    [{ kind: 'anchor', section: 'testimonials' }, '/#reviews', '/en#reviews'],
    [{ kind: 'detail', entity: 'case-study', slug: 'survey-redesign' }, '/case-studies/survey-redesign', '/en/case-studies/survey-redesign'],
    [{ kind: 'detail', entity: 'product', slug: 'atlas' }, '/products/atlas', '/en/products/atlas'],
    [{ kind: 'none' }, null, null],
  ];

  for (const [destination, bn, en] of cases) {
    it(`${describeDestination(destination)} resolves per language`, () => {
      expect(destinationHref(destination, 'bn')).toBe(bn);
      expect(destinationHref(destination, 'en')).toBe(en);
    });
  }
});

describe('round trip', () => {
  it('survives encode then decode', () => {
    const destination: Destination = { kind: 'anchor', section: 'process' };
    expect(decodeDestination(encodeDestination(destination))).toEqual(destination);
  });

  it('falls back to no link for corrupt or unsafe stored values', () => {
    expect(decodeDestination('{not json')).toEqual({ kind: 'none' });
    expect(decodeDestination(null)).toEqual({ kind: 'none' });
    expect(decodeDestination('{"kind":"external","url":"javascript:alert(1)"}')).toEqual({ kind: 'none' });
  });
});

describe('external link marking', () => {
  it('flags only off-site hrefs', () => {
    expect(isExternalHref('https://example.com')).toBe(true);
    expect(isExternalHref('mailto:a@b.com')).toBe(true);
    expect(isExternalHref('/en#services')).toBe(false);
    expect(isExternalHref(null)).toBe(false);
  });
});
