'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { Lang } from '@/lib/i18n';
import { CONSENT_EVENT } from '@/components/site/consent/ConsentBanner';
import { TAG_EVENT } from '@/lib/marketing/browser';

/**
 * GP-06.2 — the first-party tracker.
 *
 * It does nothing at all until the consent interface says something optional is permitted.
 * There is no identifier requested and no beacon sent before that event arrives; `detect`
 * and `enabled` both start false and only the consent event sets them. An unresolved state
 * is not a short window during which collection happens quietly — it is the state in which
 * this component has not started.
 *
 * Two permissions, two sinks, one piece of detection:
 *
 *   * `enabled` — analytics. Controls whether anything is sent to this site's own
 *     endpoint. Nothing is written to our database without it.
 *   * `detect` — analytics **or** marketing. Controls whether the listeners do anything at
 *     all, because a visitor who allowed marketing and refused analytics still needs their
 *     pixel to work, and writing the click detection a second time inside the advertising
 *     runtime is how the two copies would drift apart.
 *
 * What `detect` does on its own is dispatch an in-page `window` event. That is not a
 * network request and not a record; the advertising runtime listens for it and applies its
 * own per-destination permission before anything leaves the browser.
 *
 * What it sends: the route that was opened, clicks on approved calls to action and contact
 * links, the first focus of the inquiry form, and a submission attempt. What it cannot
 * send, because there is no code here that reads them: field values, page text, the query
 * string, cursor positions, keystrokes or anything resembling a recording.
 *
 * Failures are swallowed. A page view that cannot be counted is a lost page view; it is
 * never a broken page and never a failed inquiry.
 */

type Decisions = { status: string; analytics: boolean; marketing: boolean };

type QueuedEvent = {
  name: string;
  id: string;
  path: string;
  entityType?: string;
  entityId?: number;
  cta?: string;
  props?: Record<string, string>;
};

/** The acquisition context, captured once per tab from the landing URL. */
type StoredContext = {
  landingPath: string;
  referrer: string;
  utm: { source: string; medium: string; campaign: string; content: string; term: string };
  click: { gclid: string; gbraid: string; wbraid: string; fbclid: string };
};

const CONTEXT_KEY = 'rb:acq';

function readContext(lang: Lang): StoredContext & { locale: Lang; path: string } {
  let stored: StoredContext | null = null;
  try {
    const raw = sessionStorage.getItem(CONTEXT_KEY);
    if (raw) stored = JSON.parse(raw) as StoredContext;
  } catch {
    stored = null;
  }
  if (!stored) {
    const params = new URLSearchParams(window.location.search);
    const value = (key: string) => (params.get(key) ?? '').slice(0, 200);
    stored = {
      landingPath: window.location.pathname,
      referrer: document.referrer || '',
      utm: {
        source: value('utm_source'),
        medium: value('utm_medium'),
        campaign: value('utm_campaign'),
        content: value('utm_content'),
        term: value('utm_term'),
      },
      // Collected from the URL here, but only ever stored by the server when marketing
      // permission exists — see visitContextFrom in src/lib/analytics/visitors.ts.
      click: { gclid: value('gclid'), gbraid: value('gbraid'), wbraid: value('wbraid'), fbclid: value('fbclid') },
    };
    try {
      sessionStorage.setItem(CONTEXT_KEY, JSON.stringify(stored));
    } catch {
      // A browser with storage disabled still gets counted; it just re-reads the URL.
    }
  }
  return { ...stored, locale: lang, path: window.location.pathname };
}

export default function Tracker({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const enabled = useRef(false);
  const detect = useRef(false);
  const formStarted = useRef(false);
  const lastPath = useRef<string | null>(null);
  /** Set by the effect below so the navigation effect sends through the same path. */
  const sendRef = useRef<((event: { name: string; props?: Record<string, string> }) => void) | null>(null);

  // One queue, flushed on a short timer, so a burst of clicks is one request.
  const queue = useRef<QueuedEvent[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function flush() {
      timer.current = null;
      const events = queue.current.splice(0, 20);
      if (!events.length || !enabled.current) return;
      const payload = JSON.stringify({ events, context: readContext(lang) });
      try {
        // keepalive so a click that navigates away still reports.
        void fetch('/api/analytics', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Nothing to do, and nothing to tell the visitor.
      }
    }

    function send(event: Omit<QueuedEvent, 'id' | 'path'> & { path?: string }) {
      if (!detect.current) return;
      const id = crypto.randomUUID();

      // The advertising runtime's copy. In-page only; it applies its own permission per
      // destination, and in the shipped configuration there is no destination to apply it
      // to, so this dispatch reaches nothing.
      try {
        window.dispatchEvent(
          new CustomEvent(TAG_EVENT, {
            detail: { name: event.name, id, props: event.props, cta: event.cta },
          }),
        );
      } catch {
        // An environment without CustomEvent still records to our own endpoint.
      }

      if (!enabled.current) return;
      queue.current.push({
        ...event,
        id,
        path: event.path ?? window.location.pathname,
      });
      if (!timer.current) timer.current = setTimeout(flush, 400);
    }

    sendRef.current = (event) => send(event as Omit<QueuedEvent, 'id' | 'path'>);

    function pageView() {
      const path = window.location.pathname;
      if (lastPath.current === path) return;
      lastPath.current = path;
      send({ name: 'page_view', props: { locale: lang } });

      // The detail pages identify themselves, so a view can be attributed to the record
      // rather than to a string. The attribute is set by the page, never guessed from text.
      const marker = document.querySelector<HTMLElement>('[data-entity-type][data-entity-id]');
      const type = marker?.dataset.entityType;
      const id = Number(marker?.dataset.entityId);
      const viewEvent: Record<string, string> = {
        service: 'service_view',
        product: 'product_view',
        project: 'project_view',
        case_study: 'case_study_view',
      };
      if (type && viewEvent[type] && Number.isInteger(id) && id > 0) {
        send({ name: viewEvent[type], entityType: type, entityId: id, props: { locale: lang } });
      }
    }

    function onClick(nativeEvent: MouseEvent) {
      const target = (nativeEvent.target as HTMLElement | null)?.closest<HTMLElement>('a, button');
      if (!target) return;

      const href = target.getAttribute('href') ?? '';
      // Contact links. Opening one is an intent to talk, not a conversation that happened.
      const channel = href.startsWith('mailto:')
        ? 'email'
        : href.startsWith('tel:')
          ? 'phone'
          : /(?:wa\.me|api\.whatsapp\.com)/.test(href)
            ? 'whatsapp'
            : /t\.me\//.test(href)
              ? 'telegram'
              : '';
      if (channel) {
        send({ name: 'contact_link_click', props: { locale: lang, channel } });
        return;
      }

      const cta = target.dataset.cta;
      const intent = target.dataset.ctaIntent;
      if (cta || target.dataset.analytics === 'cta' || href.includes('#inquiry')) {
        send({
          name: 'cta_click',
          cta,
          props: {
            locale: lang,
            ...(intent ? { intent } : {}),
            ...(target.dataset.ctaPosition ? { position: target.dataset.ctaPosition } : {}),
          },
        });
      }
    }

    function onFocusIn(nativeEvent: FocusEvent) {
      if (formStarted.current) return;
      const field = nativeEvent.target as HTMLElement | null;
      if (!field?.closest('#inquiry form')) return;
      formStarted.current = true;
      // The event records that the form was started. It carries no field name and no value.
      send({ name: 'form_start', props: { locale: lang } });
    }

    function onSubmit(nativeEvent: Event) {
      const form = nativeEvent.target as HTMLElement | null;
      if (!form?.closest('#inquiry')) return;
      // An attempt, which may still fail validation. Whether a lead exists is decided by
      // the server, and the server records that separately.
      send({ name: 'form_submit_attempt', props: { locale: lang } });
    }

    function start(decisions: Decisions) {
      const resolved = decisions.status === 'resolved';
      const wasDetecting = detect.current;

      // Analytics governs our own collection. A withdrawal empties the queue as well as
      // closing it: events already detected and not yet flushed are not owed to anybody.
      enabled.current = resolved && decisions.analytics;
      if (!enabled.current) queue.current = [];

      detect.current = resolved && (decisions.analytics || decisions.marketing);
      // So a visitor who withdraws and then permits again on the same page is counted once
      // from that point, rather than having the current page silently skipped.
      if (!detect.current) lastPath.current = null;
      if (detect.current && !wasDetecting) pageView();
    }

    const onConsent = (event: Event) => start((event as CustomEvent).detail as Decisions);
    window.addEventListener(CONSENT_EVENT, onConsent);
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('submit', onSubmit, true);
    const onHide = () => {
      if (timer.current) clearTimeout(timer.current);
      flush();
    };
    document.addEventListener('visibilitychange', onHide);

    return () => {
      window.removeEventListener(CONSENT_EVENT, onConsent);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('visibilitychange', onHide);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [lang]);

  /**
   * A client-side navigation is a new page view for the same session.
   *
   * It goes through the same `send` as every other event — which is why `sendRef` exists —
   * so the advertising runtime sees route changes too, and so there is one place where a
   * page view is counted. The earlier version of this effect posted its own request and
   * had to repeat the queue and context handling; that was two code paths for one event.
   */
  useEffect(() => {
    if (!detect.current) return;
    const path = window.location.pathname;
    if (lastPath.current === path) return;
    lastPath.current = path;
    sendRef.current?.({ name: 'page_view', props: { locale: lang } });
  }, [pathname, lang]);

  return null;
}
