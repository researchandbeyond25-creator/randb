/**
 * GP-06.2 — the event registry.
 *
 * One list, in one place, and the collection endpoint accepts nothing that is not on it.
 * That is the point of a registry rather than a free-form `track(name, props)`: an
 * endpoint that accepts arbitrary names accepts arbitrary data, and the first thing that
 * ends up in arbitrary data is something nobody meant to collect.
 *
 * Two kinds of restriction are expressed here:
 *
 * 1. **Which events exist.** `EVENTS` mirrors the `analytics_event_types` rows created in
 *    migration 0006. A name not in this object is rejected before any validation of what
 *    it carries.
 * 2. **Which fields each event may carry.** `ALLOWED_PROPS` is an allowlist per event, not
 *    a denylist of things to strip. Anything else the browser sends is dropped silently —
 *    not stored and not echoed back.
 *
 * What may never be collected, stated here because this is the file somebody would have
 * to edit to break it: form field contents, names, email addresses, phone numbers,
 * research requirements, inquiry descriptions, passwords, keystrokes, clipboard contents,
 * attachments, arbitrary page text, and any URL query string. There is no event, and no
 * allowed property, through which any of those can arrive.
 */

export type EventCategory = 'page' | 'engagement' | 'intent' | 'conversion' | 'lifecycle';

export type EventSpec = {
  category: EventCategory;
  requiredConsent: 'analytics' | 'marketing';
  /**
   * True for events only the server may assert. A browser claiming one of these is
   * refused: whether a lead exists, was qualified or converted is something this database
   * knows, and taking a client's word for it would let anyone inflate the funnel with a
   * single request.
   */
  authoritative: boolean;
  /** What the dashboard's metric dictionary says this counts, in one sentence. */
  means: string;
};

export const EVENTS = {
  page_view: { category: 'page', requiredConsent: 'analytics', authoritative: false, means: 'A page was opened by a consented visitor.' },
  service_view: { category: 'engagement', requiredConsent: 'analytics', authoritative: false, means: 'A service detail page was opened.' },
  product_view: { category: 'engagement', requiredConsent: 'analytics', authoritative: false, means: 'A product detail page was opened.' },
  project_view: { category: 'engagement', requiredConsent: 'analytics', authoritative: false, means: 'A project detail page was opened.' },
  case_study_view: { category: 'engagement', requiredConsent: 'analytics', authoritative: false, means: 'A case study was opened.' },
  cta_click: { category: 'intent', requiredConsent: 'analytics', authoritative: false, means: 'An approved call-to-action was clicked. Not a form submission.' },
  consultation_start: { category: 'intent', requiredConsent: 'analytics', authoritative: false, means: 'The consultation flow was started.' },
  form_start: { category: 'intent', requiredConsent: 'analytics', authoritative: false, means: 'The inquiry form was focused for the first time in this session.' },
  form_submit_attempt: { category: 'intent', requiredConsent: 'analytics', authoritative: false, means: 'A submission was attempted. It may have failed validation; it is not a lead.' },
  contact_link_click: { category: 'intent', requiredConsent: 'analytics', authoritative: false, means: 'A WhatsApp, email or phone link was opened. It is not a conversation and not a reply.' },
  lead_created: { category: 'conversion', requiredConsent: 'analytics', authoritative: true, means: 'The server stored an inquiry. One per lead, and only ever one.' },
  lead_qualified: { category: 'lifecycle', requiredConsent: 'analytics', authoritative: true, means: 'An administrator marked a lead qualified.' },
  lead_converted: { category: 'lifecycle', requiredConsent: 'analytics', authoritative: true, means: 'An administrator marked a lead converted. It is not a confirmed payment.' },
} as const satisfies Record<string, EventSpec>;

export type EventName = keyof typeof EVENTS;

export const EVENT_NAMES = Object.keys(EVENTS) as EventName[];

export function isEventName(value: unknown): value is EventName {
  return typeof value === 'string' && Object.hasOwn(EVENTS, value);
}

/** Events a browser may send. The authoritative ones are not among them. */
export function isClientEvent(name: EventName): boolean {
  return !EVENTS[name].authoritative;
}

export const ENTITY_TYPES = ['service', 'product', 'project', 'case_study', 'industry', 'page'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export function isEntityType(value: unknown): value is EntityType {
  return typeof value === 'string' && (ENTITY_TYPES as readonly string[]).includes(value);
}

/**
 * The allowlist of extra fields, per event.
 *
 * Short on purpose. Each one is a closed vocabulary or a bounded identifier chosen by the
 * site itself, never something a visitor typed. `intent` is the consultation intent the
 * form already records; `cta` is the id of an approved call-to-action; `position` says
 * where on the page a control was, not where a cursor went.
 */
export const ALLOWED_PROPS: Record<EventName, readonly string[]> = {
  page_view: ['locale'],
  service_view: ['locale'],
  product_view: ['locale'],
  project_view: ['locale'],
  case_study_view: ['locale'],
  cta_click: ['locale', 'cta', 'position', 'intent'],
  consultation_start: ['locale', 'intent'],
  form_start: ['locale'],
  form_submit_attempt: ['locale', 'outcome'],
  contact_link_click: ['locale', 'channel'],
  lead_created: ['locale', 'intent'],
  lead_qualified: [],
  lead_converted: [],
};

/** Values each allowlisted field may take. Anything else is dropped. */
const PROP_RULES: Record<string, (value: unknown) => boolean> = {
  locale: (v) => v === 'bn' || v === 'en',
  // The CTA id is chosen by the CMS, so it is a short slug rather than free text.
  cta: (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(v),
  position: (v) => typeof v === 'string' && ['hero', 'header', 'section', 'footer', 'inline', 'floating'].includes(v),
  intent: (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(v),
  outcome: (v) => v === 'validation_failed' || v === 'accepted' || v === 'rejected',
  channel: (v) => v === 'whatsapp' || v === 'email' || v === 'phone' || v === 'telegram',
};

/**
 * Keeps only what this event is allowed to carry.
 *
 * Silent rather than an error: a client sending something extra is far more likely to be
 * an old page than an attack, and failing the whole event would lose a legitimate page
 * view to a stale field. What it must never do is keep the extra field.
 */
export function sanitizeProps(name: EventName, input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const allowed = ALLOWED_PROPS[name];
  const out: Record<string, string> = {};
  for (const key of allowed) {
    const value = (input as Record<string, unknown>)[key];
    if (value === undefined || value === null) continue;
    const rule = PROP_RULES[key];
    if (rule && rule(value)) out[key] = String(value);
  }
  return out;
}

/**
 * A path, stripped of everything that could carry personal information.
 *
 * The query string goes first and entirely: a reference code, an email address or a token
 * in a link is exactly the kind of thing that ends up in a URL, and an allowlist of "safe"
 * parameters would be a list somebody has to keep correct forever. The fragment goes with
 * it. What is left is the route, which is what a page-view count is about.
 */
export function safePath(input: unknown): string {
  if (typeof input !== 'string' || !input) return '';
  let path = input;
  // An absolute URL is accepted only to be reduced to its path; a foreign host is dropped.
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return '';
    }
  }
  path = path.split('?')[0].split('#')[0];
  if (!path.startsWith('/') || path.startsWith('//')) return '';
  if (/[\u0000-\u001f\u007f]/u.test(path)) return '';
  return path.slice(0, 300);
}

/** A referring host, without the path that would say which page on it. */
export function safeReferrerHost(input: unknown): string {
  if (typeof input !== 'string' || !input) return '';
  try {
    const host = new URL(input).hostname.toLowerCase();
    return /^[a-z0-9.-]{1,253}$/.test(host) ? host : '';
  } catch {
    return '';
  }
}
