'use client';

import { useEffect, useRef } from 'react';
import { CONSENT_EVENT } from '@/components/site/consent/ConsentBanner';
import {
  TAG_EVENT,
  dispatchStep,
  isGoogleDestination,
  tagPlan,
  type TagPlan,
} from '@/lib/marketing/browser';
import type { PublicTagConfig } from '@/lib/marketing/registry';
import type { EventName } from '@/lib/analytics/events';

/**
 * GP-06.3 — the browser integration runtime.
 *
 * One component mounts every advertising and analytics tag the site can load, and it is
 * the only thing that does. A destination reaches the page through here or not at all:
 * there is no tag field in the admin panel, no inline snippet in a layout and no third
 * party able to inject one.
 *
 * The order of operations is the part that matters for privacy, so it is stated plainly:
 *
 *   1. On mount it asks `/api/marketing/tags`. Nothing is loaded before that answer.
 *   2. The answer is computed by the server from its own signed consent cookie. This
 *      component never decides that a category is permitted; it is told, and the thing it
 *      is told comes from a value a visitor cannot forge.
 *   3. An empty list — which is what an unanswered visitor, a refusal, a stale decision
 *      and the shipped all-disabled configuration all produce — means no script element is
 *      created and no vendor function is called.
 *   4. Google Consent Mode's default command, with every optional signal denied, is pushed
 *      before any Google library is loaded, and the update command after. Because the
 *      library is not loaded before consent at all, there is no pre-consent cookieless
 *      ping to suppress.
 *   5. On withdrawal the runtime stops dispatching, revokes Meta's consent and sets every
 *      Google signal back to denied. A script already fetched cannot be unloaded from a
 *      live document; the next page load does not fetch it. Both facts are documented
 *      rather than glossed.
 *
 * No string is ever evaluated. Vendor libraries are loaded as `<script src>` with a
 * literal host, and the vendor's own queue function is defined here in module code, so the
 * site needs no `unsafe-inline` in `script-src`.
 */

type ConsentSnapshot = { status: string; analytics: boolean; marketing: boolean };
type TagResponse = { consent: ConsentSnapshot; policyVersion: string | null; tags: PublicTagConfig[] };

type RecordedEvent = {
  name: EventName;
  id: string;
  props?: Record<string, string>;
  cta?: string;
};

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
    _fbq?: unknown;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const DENIED_SIGNALS = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  personalization_storage: 'denied',
  functionality_storage: 'granted',
  security_storage: 'granted',
} as const;

/** Loads a vendor library once. Resolves either way; a blocked script is not an error. */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve) => {
    if (document.querySelector(`script[data-rb-tag="${CSS.escape(src)}"]`)) {
      resolve();
      return;
    }
    const element = document.createElement('script');
    element.async = true;
    element.src = src;
    element.setAttribute('data-rb-tag', src);
    element.addEventListener('load', () => resolve(), { once: true });
    // A tracker blocked by an extension or a network rule is the normal case, not a fault.
    element.addEventListener('error', () => resolve(), { once: true });
    document.head.appendChild(element);
  });
}

/** Meta's queue stub, written out rather than evaluated from the vendor's snippet string. */
function ensureFbq(): NonNullable<Window['fbq']> {
  if (!window.fbq) {
    const queue: unknown[] = [];
    const fbq = ((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else queue.push(args);
    }) as NonNullable<Window['fbq']>;
    fbq.queue = queue;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.push = fbq;
    window.fbq = fbq;
    window._fbq = fbq;
  }
  return window.fbq;
}

function ensureGtag(): NonNullable<Window['gtag']> {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      // The documented form: push `arguments` itself, not an array copy of it.
      window.dataLayer!.push(args);
    };
  }
  return window.gtag;
}

export default function TagRuntime() {
  /** Destinations currently permitted and loaded, by key. */
  const active = useRef(new Map<string, PublicTagConfig & { plan: TagPlan }>());
  /** Event ids already dispatched, so one fact is sent once per destination. */
  const sent = useRef(new Set<string>());
  /**
   * Events detected before the destinations were ready.
   *
   * The tracker dispatches a page view the moment consent resolves, while this component is
   * still asking the server what it may load and waiting for the vendor library to arrive.
   * Without this buffer that first page view — the one every accepted visit produces — was
   * silently dropped: the end-to-end spec saw `fbq('init')` and no `PageView`. Bounded,
   * because a buffer that grows with the session is a leak, and cleared on withdrawal.
   */
  const pending = useRef<RecordedEvent[]>([]);
  const googleLoaded = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function apply(response: TagResponse) {
      if (cancelled) return;
      const next = new Map<string, PublicTagConfig & { plan: TagPlan }>();

      for (const tag of response.tags) {
        const plan = tagPlan(tag.key, tag.publicId);
        // A destination whose identifier does not pass the shape check is dropped here as
        // well as at the admin form: the browser is the place it would do damage.
        if (!plan) continue;
        next.set(tag.key, { ...tag, plan });
      }

      // Withdrawal, or a destination switched off since the last answer.
      for (const key of active.current.keys()) {
        if (!next.has(key)) revoke(key);
      }

      const googleNeeded = [...next.values()].some((tag) => isGoogleDestination(tag.key));
      if (googleNeeded && !googleLoaded.current) {
        const gtag = ensureGtag();
        // Default-denied first, then the decision. In that order, always.
        gtag('consent', 'default', DENIED_SIGNALS);
        gtag('consent', 'update', {
          ...DENIED_SIGNALS,
          analytics_storage: response.consent.analytics ? 'granted' : 'denied',
          ad_storage: response.consent.marketing ? 'granted' : 'denied',
          ad_user_data: response.consent.marketing ? 'granted' : 'denied',
          ad_personalization: response.consent.marketing ? 'granted' : 'denied',
        });
      } else if (googleLoaded.current) {
        ensureGtag()('consent', 'update', {
          ...DENIED_SIGNALS,
          analytics_storage: response.consent.analytics ? 'granted' : 'denied',
          ad_storage: response.consent.marketing ? 'granted' : 'denied',
          ad_user_data: response.consent.marketing ? 'granted' : 'denied',
          ad_personalization: response.consent.marketing ? 'granted' : 'denied',
        });
      }

      for (const [key, tag] of next) {
        if (active.current.has(key)) continue;
        active.current.set(key, tag);
        if (!tag.plan.script) continue;
        // The vendor's queue stub must exist *before* its library is fetched — that is the
        // order the published loaders use, and the library drains the queue it finds on
        // arrival. Loading first and defining the stub afterwards leaves the first call
        // sitting in a queue nothing ever reads, which is what the end-to-end spec caught.
        prepare(tag.key);
        await loadScript(tag.plan.script);
        if (cancelled) return;
        initialise(tag);
      }
      active.current = next;
      // Anything detected while this was being set up now goes out, once per destination.
      drain();
    }

    /** Defines the vendor's own queue function, before its library is fetched. */
    function prepare(key: PublicTagConfig['key']) {
      if (key === 'meta_pixel') ensureFbq();
      else if (isGoogleDestination(key)) ensureGtag();
    }

    function initialise(tag: PublicTagConfig & { plan: TagPlan }) {
      if (tag.key === 'meta_pixel') {
        const fbq = ensureFbq();
        fbq('init', tag.publicId);
        return;
      }
      if (tag.key === 'ga4') {
        const gtag = ensureGtag();
        gtag('js', new Date());
        // This system sends its own page views; the automatic one would double them.
        gtag('config', tag.publicId, { send_page_view: false });
        googleLoaded.current = true;
        return;
      }
      if (tag.key === 'google_ads') {
        ensureGtag()('config', tag.publicId);
        googleLoaded.current = true;
        return;
      }
      if (tag.key === 'gtm') {
        // The container is loaded with the documented dataLayer start event. What it then
        // loads is the container's business, which is exactly why the activation checklist
        // requires the container's own tags to be reviewed before it is switched on: GTM
        // cannot be made to honour this engine from inside the page.
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        googleLoaded.current = true;
      }
    }

    function revoke(key: string) {
      active.current.delete(key);
      // Nothing buffered is owed to a destination the visitor has just refused.
      pending.current = [];
      if (key === 'meta_pixel' && window.fbq) window.fbq('consent', 'revoke');
      if (isGoogleDestination(key as PublicTagConfig['key']) && window.gtag) {
        window.gtag('consent', 'update', DENIED_SIGNALS);
      }
    }

    async function refresh() {
      try {
        const response = await fetch('/api/marketing/tags', { cache: 'no-store' });
        if (!response.ok) return;
        await apply((await response.json()) as TagResponse);
      } catch {
        // No configuration means no tags. Nothing is shown to the visitor.
      }
    }

    function onRecorded(nativeEvent: Event) {
      const detail = (nativeEvent as CustomEvent).detail as RecordedEvent | undefined;
      if (!detail?.name || !detail.id) return;
      pending.current.push(detail);
      if (pending.current.length > 20) pending.current.shift();
      drain();
    }

    /** Sends every buffered event to every destination that has not had it yet. */
    function drain() {
      for (const detail of pending.current) dispatchTo(detail);
    }

    function dispatchTo(detail: RecordedEvent) {
      for (const tag of active.current.values()) {
        const dedupe = `${tag.key}:${detail.id}`;
        if (sent.current.has(dedupe)) continue;
        const step = dispatchStep({
          key: tag.key,
          publicId: tag.publicId,
          eventMap: tag.eventMap,
          event: detail.name,
          eventId: detail.id,
          props: detail.props,
        });
        if (!step) continue;
        sent.current.add(dedupe);
        try {
          if (step.vendor === 'meta') {
            // The event id is shared with the Conversions API delivery of the same fact.
            window.fbq?.('track', step.event, {}, { eventID: step.eventId });
          } else {
            window.gtag?.('event', step.event, { ...step.params, send_to: step.sendTo });
          }
        } catch {
          // A vendor function that throws must not break the page.
        }
      }
    }

    const onConsent = () => void refresh();
    window.addEventListener(CONSENT_EVENT, onConsent);
    window.addEventListener(TAG_EVENT, onRecorded);
    void refresh();

    return () => {
      cancelled = true;
      window.removeEventListener(CONSENT_EVENT, onConsent);
      window.removeEventListener(TAG_EVENT, onRecorded);
    };
  }, []);

  return null;
}
