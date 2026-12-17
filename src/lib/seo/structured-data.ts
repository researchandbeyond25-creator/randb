import type { SeoDefaults } from './resolve';

/**
 * GP-07.2 — structured data, generated in one typed place.
 *
 * Four types, and only four: `Organization`, `WebSite`, `BreadcrumbList` and `Service`.
 * Each is emitted only from facts this system actually holds.
 *
 * ## What is deliberately absent, and why
 *
 * `AggregateRating`, `Review`, `Offer`, `Product` with a price, `award`, `LocalBusiness`
 * with an address, and any credential or certification property. This system holds no
 * verified reviews, no ratings, no prices, no award records, no verified street address and
 * no credential register. Emitting any of them would be a fabricated claim in a format
 * built to be trusted by machines — which is worse than the same claim in prose, because
 * nobody reads it before it is believed.
 *
 * Testimonials exist in the CMS, but a testimonial is not a `Review`: there is no rating,
 * no verified author identity and no moderation record behind it. It stays visible copy.
 *
 * ## No promises about rich results
 *
 * Valid structured data makes a page *eligible* for a rich result. Nothing here, and
 * nothing in the admin screens, says a rich result will appear: that is Google's decision,
 * made later, and this system has no way to observe it.
 *
 * ## Serialisation
 *
 * `jsonLdScript` escapes `<`, `>` and `&` before the JSON reaches the document. A `</script>`
 * sequence inside a CMS value would otherwise end the block early and turn owner-entered
 * text into markup — the one way a JSON-LD block becomes an injection point.
 */

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonLd = { '@context': 'https://schema.org'; '@type': string } & Record<string, JsonValue>;

/** Drops empty strings, empty arrays and nulls, so no property is emitted with no value. */
function compact(input: Record<string, JsonValue | undefined>): Record<string, JsonValue> {
  const out: Record<string, JsonValue> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

export function organizationLd(defaults: SeoDefaults, origin: string, logoPath?: string | null): JsonLd | null {
  if (!defaults.structuredDataEnabled || !defaults.organizationName) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    ...compact({
      name: defaults.organizationName,
      legalName: defaults.organizationLegalName,
      url: origin,
      logo: logoPath ? `${origin}${logoPath}` : undefined,
      email: defaults.organizationEmail,
      telephone: defaults.organizationPhone,
      // An area served is a statement of where the business works. It is not an address,
      // and no `PostalAddress` is emitted, because this system holds no verified one.
      areaServed: defaults.organizationArea,
      sameAs: defaults.sameAs.filter((url) => /^https:\/\//.test(url)),
    }),
  };
}

export function webSiteLd(defaults: SeoDefaults, origin: string): JsonLd | null {
  if (!defaults.structuredDataEnabled || !defaults.organizationName) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    ...compact({
      name: defaults.organizationName,
      url: origin,
      inLanguage: ['bn-BD', 'en'],
      // No `SearchAction`: this site has no search endpoint, and declaring one that does
      // not exist is how a sitelinks search box points at a 404.
      publisher: { '@type': 'Organization', name: defaults.organizationName },
    }),
  };
}

export function breadcrumbLd(
  origin: string,
  trail: { name: string; path: string }[],
): JsonLd | null {
  const items = trail.filter((item) => item.name.trim() && item.path.startsWith('/'));
  if (items.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

/**
 * A service the business offers.
 *
 * No `offers`, no `priceRange`, no rating. A service's "from" price in the CMS is a
 * starting figure for a quotation, not an offer with terms, and presenting it as an `Offer`
 * would assert a price the business has not committed to.
 */
export function serviceLd(input: {
  defaults: SeoDefaults;
  origin: string;
  name: string;
  description?: string;
  path: string;
  imagePath?: string | null;
}): JsonLd | null {
  if (!input.defaults.structuredDataEnabled || !input.name.trim()) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    ...compact({
      name: input.name,
      description: input.description,
      url: `${input.origin}${input.path}`,
      image: input.imagePath ? `${input.origin}${input.imagePath}` : undefined,
      provider: compact({
        '@type': 'Organization',
        name: input.defaults.organizationName,
        url: input.origin,
      }) as JsonValue,
      areaServed: input.defaults.organizationArea,
    }),
  };
}

/**
 * Safe serialisation for a `<script type="application/ld+json">` block.
 *
 * The escaping is the whole point. JSON is not HTML, and a browser parsing a script element
 * looks for `</script` in the raw text regardless of what the content claims to be. The
 * three replacements below make that sequence unproduceable while leaving the JSON valid —
 * `<` parses back to `<` for any consumer.
 */
export function jsonLdScript(documents: (JsonLd | null)[]): string | null {
  const present = documents.filter((doc): doc is JsonLd => doc !== null);
  if (present.length === 0) return null;
  const payload = present.length === 1 ? present[0] : present;
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
