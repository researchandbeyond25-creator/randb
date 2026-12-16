import type { EventName } from '@/lib/analytics/events';
import type { IntegrationKey } from './registry';

/**
 * GP-06.3 — what the browser runtime is allowed to load and send.
 *
 * Pure functions, no DOM. The component in
 * `src/components/site/marketing/TagRuntime.tsx` executes what this module describes, and
 * the unit tests assert on the description — which is the part worth pinning, because the
 * mistakes that matter here are "loaded something it should not have" and "sent something
 * it should not have", both of which are visible in the plan.
 *
 * Two deliberate differences from the snippets in tags.ts:
 *
 *   1. **No inline script is injected.** The loader creates a `<script src>` element for
 *      the vendor library and calls the vendor's own function from module code. The
 *      snippets in tags.ts remain the documented reference for what a tag manager would
 *      paste; nothing in the running site evaluates a string. That keeps the site
 *      compatible with a `script-src` policy that has no `unsafe-inline`, which is the
 *      whole reason for doing it this way.
 *   2. **Nothing is loaded from a database row alone.** The host of every script below is
 *      a literal in this file. The only variable part is the published identifier, which
 *      is validated against a per-platform shape before storage and appended as a query
 *      parameter here, encoded.
 */

/**
 * The in-page event the first-party tracker emits for every event it records.
 *
 * It is a `window` CustomEvent and goes nowhere near the network. It exists so that the
 * click, page-view and contact-link detection is written once, in the tracker, and both
 * sinks — the first-party endpoint and the advertising runtime — read the same stream.
 * Each sink then applies its own permission: a visitor who allowed marketing but refused
 * analytics has events delivered to the pixel and nothing written to this site's database.
 */
export const TAG_EVENT = 'rb:event';

/** The published identifier shapes already allow only these characters; enforced again. */
const ID_SAFE = /^[A-Za-z0-9_.-]{1,64}$/;

export function isSafePublicId(value: string): boolean {
  return ID_SAFE.test(value);
}

export type TagPlan = {
  key: IntegrationKey;
  /** Absolute URL of the vendor library, or null when the destination needs no script. */
  script: string | null;
  /** The origins this destination contacts, for the CSP note in the activation checklist. */
  origins: string[];
};

/**
 * The script each browser destination loads.
 *
 * `gtag/js` serves both GA4 and Google Ads: when both are live the runtime loads it once,
 * with the first identifier, and configures the second through `gtag('config', …)`. Loading
 * it twice would double every page view, which is the same failure GP-06 already guards
 * against with `send_page_view: false`.
 */
export function tagPlan(key: IntegrationKey, publicId: string): TagPlan | null {
  if (!isSafePublicId(publicId)) return null;
  switch (key) {
    case 'meta_pixel':
      return {
        key,
        script: 'https://connect.facebook.net/en_US/fbevents.js',
        origins: ['https://connect.facebook.net', 'https://www.facebook.com'],
      };
    case 'ga4':
    case 'google_ads':
      return {
        key,
        script: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(publicId)}`,
        origins: ['https://www.googletagmanager.com', 'https://www.google-analytics.com', 'https://www.googleadservices.com'],
      };
    case 'gtm':
      return {
        key,
        script: `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(publicId)}`,
        origins: ['https://www.googletagmanager.com'],
      };
    case 'meta_capi':
    case 'google_consent_mode':
      // Server-side, and a signal mapping, respectively. Neither loads anything.
      return null;
  }
}

/** True for a destination the runtime drives through Google's `gtag` queue. */
export function isGoogleDestination(key: IntegrationKey): boolean {
  return key === 'ga4' || key === 'google_ads' || key === 'gtm' || key === 'google_consent_mode';
}

export type DispatchStep =
  | { vendor: 'meta'; event: string; eventId: string }
  | { vendor: 'gtag'; event: string; params: Record<string, string>; sendTo: string };

/**
 * What one recorded event becomes at one destination.
 *
 * Returns null — meaning "send nothing" — whenever the destination has no mapping for the
 * event. An unmapped event is not approximated to the nearest standard one: GP-06 forbids
 * mapping an inquiry to a purchase, and the way to keep that true as the map changes is to
 * send nothing rather than to guess.
 *
 * `eventId` is carried on the Meta step so the browser event and the Conversions API
 * delivery of the same fact deduplicate against each other.
 */
export function dispatchStep(input: {
  key: IntegrationKey;
  publicId: string;
  eventMap: Record<string, string>;
  event: EventName;
  eventId: string;
  props?: Record<string, string>;
}): DispatchStep | null {
  const mapped = input.eventMap[input.event];
  if (!mapped) return null;
  if (!isSafePublicId(input.publicId)) return null;

  if (input.key === 'meta_pixel') {
    return { vendor: 'meta', event: mapped, eventId: input.eventId };
  }
  if (input.key === 'ga4' || input.key === 'google_ads') {
    return {
      vendor: 'gtag',
      event: mapped,
      // Already allow-listed upstream by sanitizeProps; narrowed again to the few keys
      // that are meaningful to a tag, so a new allow-listed property cannot silently
      // start being sent to an advertising platform.
      params: pickTagParams(input.props ?? {}),
      sendTo: input.publicId,
    };
  }
  // GTM receives dataLayer pushes rather than named vendor calls; see the runtime.
  return null;
}

/** The only event properties forwarded to a third party. */
export const TAG_PARAM_KEYS = ['locale', 'cta', 'position', 'intent', 'channel', 'entity_type'] as const;

export function pickTagParams(props: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of TAG_PARAM_KEYS) {
    const value = props[key];
    if (typeof value === 'string' && value !== '') out[key] = value.slice(0, 64);
  }
  return out;
}

/**
 * The runtime's own view of consent.
 *
 * A destination runs only when its category is permitted **and** the decision is resolved.
 * 'stale' and 'unresolved' both permit nothing: a visitor who has not seen the current
 * disclosures has not agreed to them.
 */
export function destinationPermitted(
  requiredConsent: 'analytics' | 'marketing',
  consent: { status: string; analytics: boolean; marketing: boolean },
): boolean {
  if (consent.status !== 'resolved') return false;
  return requiredConsent === 'marketing' ? consent.marketing : consent.analytics;
}
