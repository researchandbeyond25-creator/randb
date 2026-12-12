import type { SectionKey } from './types';

/**
 * GP-03 — where a call to action can point.
 *
 * Every CTA in the admin picks a destination from this model rather than typing a URL.
 * That is what makes the link safe and what keeps it correct when a route changes: the
 * stored value is "the services section" or "service #4", and the href is resolved at
 * render time for the language being rendered.
 *
 * Two rules hold the whole thing up:
 *
 *   1. A destination that does not exist cannot be chosen. Detail routes for products,
 *      GP-04 built the product, project and case-study routes, so DETAIL_ROUTES now
 *      marks those available and the picker lists them. Insights stay unavailable, so
 *      the picker still does not offer an insight destination.
 *   2. An external URL must be https, mailto or tel. Everything else — javascript:,
 *      data:, vbscript:, file:, a bare //host, a malformed string — is rejected at the
 *      point of entry, so an unsafe href cannot reach the public page at all.
 */

export type DetailEntity = 'product' | 'project' | 'case-study' | 'insight';

/**
 * Whether a public detail route exists for an entity.
 *
 * GP-04 built the product, project and case-study routes, so those three are now true
 * and the destination picker lists them. Insights remain false: the brief holds the
 * knowledge section at a boundary this batch does not cross, so there is no insight
 * route to point at and offering one would produce a 404.
 */
export const DETAIL_ROUTES: Record<DetailEntity, boolean> = {
  product: true,
  project: true,
  'case-study': true,
  insight: false,
};

/** Public pages that exist in both languages. */
export const STATIC_PAGES = [
  { path: '/', label: 'Home' },
  { path: '/services', label: 'Services' },
  { path: '/products', label: 'Products' },
  { path: '/projects', label: 'Projects' },
  { path: '/case-studies', label: 'Case studies' },
  { path: '/privacy', label: 'Privacy policy' },
  { path: '/terms', label: 'Terms' },
] as const;

/** Homepage sections a CTA can scroll to. Structural sections are not scroll targets. */
export const ANCHOR_SECTIONS: { section: SectionKey; label: string }[] = [
  { section: 'capabilities', label: 'Capabilities' },
  { section: 'services', label: 'Services' },
  { section: 'products', label: 'Products' },
  { section: 'projects', label: 'Projects' },
  { section: 'case-studies', label: 'Case studies' },
  { section: 'industries', label: 'Industries' },
  { section: 'technology', label: 'Technology' },
  { section: 'why-us', label: 'Why us' },
  { section: 'process', label: 'Process' },
  { section: 'about', label: 'About' },
  { section: 'testimonials', label: 'Testimonials' },
  { section: 'insights', label: 'Insights' },
  { section: 'faq', label: 'FAQ' },
  { section: 'consultation', label: 'Consultation form' },
];

export type Destination =
  | { kind: 'none' }
  | { kind: 'page'; path: string }
  | { kind: 'anchor'; section: SectionKey }
  | { kind: 'service'; id: number }
  | { kind: 'detail'; entity: DetailEntity; slug: string }
  | { kind: 'consultation' }
  | { kind: 'external'; url: string }
  | { kind: 'whatsapp'; phone: string; message?: string };

export type DestinationResult = { ok: true; value: Destination } | { ok: false; error: string };

const SAFE_PROTOCOLS = new Set(['https:', 'mailto:', 'tel:']);

/**
 * Validates an external URL.
 *
 * http: is rejected along with the dangerous schemes — not because it executes
 * anything, but because the public site is https-only and a mixed-content link is a
 * broken link. The owner can paste the https form.
 */
export function validateExternalUrl(raw: string): DestinationResult {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'Enter a web address.' };
  if (text.startsWith('//')) {
    return { ok: false, error: 'Start the address with https:// so it works from both languages.' };
  }

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'That is not a complete web address. Example: https://example.com/page' };
  }

  if (!SAFE_PROTOCOLS.has(url.protocol)) {
    return {
      ok: false,
      error:
        url.protocol === 'http:'
          ? 'Use https:// rather than http:// — the website is served over https.'
          : `Links using ${url.protocol} are not allowed. Use https://, mailto: or tel:`,
    };
  }
  if ((url.protocol === 'https:' || url.protocol === 'mailto:') && !url.hostname && !url.pathname) {
    return { ok: false, error: 'That address is missing its domain.' };
  }
  if (url.protocol === 'https:' && !url.hostname.includes('.')) {
    return { ok: false, error: 'That address is missing a domain name.' };
  }

  return { ok: true, value: { kind: 'external', url: url.toString() } };
}

/** Bangladesh numbers are the common case, but any 8–15 digit international number works. */
export function validateWhatsApp(rawPhone: string, message?: string): DestinationResult {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (!digits) return { ok: false, error: 'Enter the WhatsApp number, including the country code.' };
  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'A WhatsApp number is 8 to 15 digits including the country code.' };
  }
  return { ok: true, value: { kind: 'whatsapp', phone: digits, message: message?.trim() || undefined } };
}

/** Rejects a destination the site cannot currently serve. */
export function validateDestination(destination: Destination): DestinationResult {
  switch (destination.kind) {
    case 'none':
    case 'consultation':
      return { ok: true, value: destination };
    case 'page':
      return STATIC_PAGES.some((p) => p.path === destination.path)
        ? { ok: true, value: destination }
        : { ok: false, error: 'That page does not exist on the website.' };
    case 'anchor':
      return ANCHOR_SECTIONS.some((a) => a.section === destination.section)
        ? { ok: true, value: destination }
        : { ok: false, error: 'That section is not a scroll target.' };
    case 'service':
      return Number.isInteger(destination.id) && destination.id > 0
        ? { ok: true, value: destination }
        : { ok: false, error: 'Choose a service.' };
    case 'detail':
      return DETAIL_ROUTES[destination.entity]
        ? { ok: true, value: destination }
        : { ok: false, error: 'That kind of page does not exist on the website yet.' };
    case 'external':
      return validateExternalUrl(destination.url);
    case 'whatsapp':
      return validateWhatsApp(destination.phone, destination.message);
    default:
      return { ok: false, error: 'Unknown destination.' };
  }
}

/**
 * Resolves a destination to an href for one language.
 *
 * Bangla is served at the site root and English under /en, so an internal path is
 * prefixed rather than duplicated. An invalid destination resolves to null, and a CTA
 * with a null href renders as plain text — never as a dead link.
 */
/**
 * A section's key is not always the id of the element it renders: the consultation
 * form's element is `#inquiry` and the testimonials band is `#reviews`, both predating
 * the registry. Mapping them here is what keeps an anchor destination scrolling to a
 * real element instead of nowhere.
 */
const ANCHOR_IDS: Partial<Record<SectionKey, string>> = {
  consultation: 'inquiry',
  testimonials: 'reviews',
};

/** The collection segment for each detail entity. Not every plural is key + "s". */
const DETAIL_SEGMENTS: Record<DetailEntity, string> = {
  product: 'products',
  project: 'projects',
  'case-study': 'case-studies',
  insight: 'insights',
};

export function destinationHref(destination: Destination, lang: 'bn' | 'en'): string | null {
  const prefix = lang === 'en' ? '/en' : '';
  const checked = validateDestination(destination);
  if (!checked.ok) return null;

  switch (destination.kind) {
    case 'none':
      return null;
    case 'page':
      return destination.path === '/' ? prefix || '/' : `${prefix}${destination.path}`;
    case 'anchor':
      return `${prefix || '/'}#${ANCHOR_IDS[destination.section] ?? destination.section}`;
    case 'consultation':
      return `${prefix || '/'}#inquiry`;
    case 'service':
      return `${prefix || '/'}#services`;
    case 'detail':
      return `${prefix}/${DETAIL_SEGMENTS[destination.entity]}/${destination.slug}`;
    case 'external':
      return destination.url;
    case 'whatsapp': {
      const text = destination.message ? `?text=${encodeURIComponent(destination.message)}` : '';
      return `https://wa.me/${destination.phone}${text}`;
    }
    default:
      return null;
  }
}

/** True when the href leaves the site, so the link needs target and rel. */
export function isExternalHref(href: string | null): boolean {
  if (!href) return false;
  return /^(https?:|mailto:|tel:)/i.test(href);
}

/** A short, human description for the admin list and the picker's summary line. */
export function describeDestination(destination: Destination): string {
  switch (destination.kind) {
    case 'none':
      return 'No link';
    case 'page':
      return STATIC_PAGES.find((p) => p.path === destination.path)?.label ?? destination.path;
    case 'anchor':
      return `${ANCHOR_SECTIONS.find((a) => a.section === destination.section)?.label ?? destination.section} section`;
    case 'service':
      return `Service #${destination.id}`;
    case 'detail':
      return `${destination.entity} — ${destination.slug}`;
    case 'consultation':
      return 'Consultation form';
    case 'external':
      return destination.url;
    case 'whatsapp':
      return `WhatsApp +${destination.phone}`;
    default:
      return 'Unknown';
  }
}

/** Serialises for storage in a form field or a database column. */
export function encodeDestination(destination: Destination): string {
  return JSON.stringify(destination);
}

/**
 * GP-04 — reads a destination that came back from the database.
 *
 * A JSONB column arrives as an object, a form field as a string, and either may hold
 * something stale: a destination saved when a detail route existed, or one written by
 * an older version. Returns null rather than a usable value when it does not validate,
 * so a caller has to decide what to do about it instead of silently rendering a link.
 */
export function parseDestination(value: unknown): Destination | null {
  let candidate: unknown = value;
  if (typeof value === 'string') {
    if (!value.trim()) return null;
    try {
      candidate = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== 'object') return null;
  const checked = validateDestination(candidate as Destination);
  return checked.ok ? checked.value : null;
}

export function decodeDestination(raw: string | null | undefined): Destination {
  if (!raw) return { kind: 'none' };
  try {
    const parsed = JSON.parse(raw) as Destination;
    const checked = validateDestination(parsed);
    return checked.ok ? checked.value : { kind: 'none' };
  } catch {
    return { kind: 'none' };
  }
}
