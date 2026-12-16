import { afterEach, describe, expect, it } from 'vitest';
import {
  ALLOWED_PROPS,
  EVENTS,
  EVENT_NAMES,
  isClientEvent,
  isEntityType,
  isEventName,
  safePath,
  safeReferrerHost,
  sanitizeProps,
} from '@/lib/analytics/events';
import {
  CONSENT_MODE_SIGNALS,
  consentModeDefaultSnippet,
  consentModeState,
  consentModeUpdateSnippet,
  jsString,
  tagSnippet,
} from '@/lib/marketing/tags';
import { buildPayload, LIVE_DELIVERY_ENV, liveDeliveryPermitted, payloadDigest, transportFor } from '@/lib/marketing/transport';
import { DEFAULT_EVENT_MAP, INTEGRATION_KEYS, type Integration } from '@/lib/marketing/registry';

/**
 * GP-06.2 and GP-06.3 — the rules that are supposed to be impossible to break by accident.
 *
 * These are the checks that would fail if somebody later widened the event allowlist, let a
 * query string into a stored path, mapped an inquiry to a purchase, or made live delivery
 * reachable from a development machine. They are deliberately about the constraints rather
 * than about the happy path.
 */

function integration(over: Partial<Integration> = {}): Integration {
  return {
    key: 'meta_pixel',
    displayName: 'Meta Pixel',
    vendor: 'Meta',
    surface: 'browser',
    requiredConsent: 'marketing',
    mode: 'disabled',
    publicId: '',
    credentialEnv: '',
    eventMap: { ...DEFAULT_EVENT_MAP.meta_pixel } as Record<string, string>,
    lastCheckedAt: null,
    lastCheckStatus: '',
    lastCheckDetail: '',
    ...over,
  };
}

describe('GP-06.2 event registry', () => {
  it('has exactly the thirteen initial events', () => {
    expect(EVENT_NAMES).toHaveLength(13);
    expect(new Set(EVENT_NAMES).size).toBe(13);
  });

  it('refuses a name that is not in the registry', () => {
    for (const name of ['purchase', 'click', '', 'page_view ', 'PAGE_VIEW', '__proto__']) {
      expect(isEventName(name)).toBe(false);
    }
    expect(isEventName('page_view')).toBe(true);
  });

  it('keeps the three authoritative events off limits to a browser', () => {
    const authoritative = EVENT_NAMES.filter((name) => EVENTS[name].authoritative);
    expect(authoritative).toEqual(['lead_created', 'lead_qualified', 'lead_converted']);
    for (const name of authoritative) expect(isClientEvent(name)).toBe(false);
  });

  it('describes a submission attempt and a conversion as what they are', () => {
    expect(EVENTS.form_submit_attempt.means).toMatch(/attempt/i);
    expect(EVENTS.form_submit_attempt.authoritative).toBe(false);
    // The conversion event's own description says it is not a payment, so the registry
    // cannot be read as claiming money changed hands.
    expect(EVENTS.lead_converted.means).toMatch(/not a confirmed payment/i);
    expect(EVENTS.contact_link_click.means).toMatch(/open|link/i);
  });

  it('allowlists properties rather than filtering them', () => {
    // Nothing in the allowlist is a free-text field a visitor could type into.
    for (const name of EVENT_NAMES) {
      for (const prop of ALLOWED_PROPS[name]) {
        expect(prop).toMatch(/^(locale|cta|position|intent|outcome|channel|entity_type|entity_id)$/);
      }
    }
  });

  it('drops everything the allowlist does not name', () => {
    const props = sanitizeProps('cta_click', {
      locale: 'en',
      cta: 'hero_primary',
      email: 'someone@example.com',
      name: 'A Person',
      message: 'my research requirements',
      password: 'hunter2',
      note: 'x'.repeat(5000),
    });
    expect(Object.keys(props).sort()).toEqual(['cta', 'locale']);
    expect(JSON.stringify(props)).not.toMatch(/example\.com|A Person|requirements|hunter2/);
  });

  it('refuses a value outside a closed vocabulary', () => {
    expect(sanitizeProps('page_view', { locale: 'fr' }).locale).toBeUndefined();
    expect(sanitizeProps('page_view', { locale: 'en' }).locale).toBe('en');
  });

  it('never stores a query string or a fragment', () => {
    expect(safePath('/services?utm_source=facebook&ref=RB-1234-5678')).toBe('/services');
    expect(safePath('/en/contact#form')).toBe('/en/contact');
    expect(safePath('/en/contact?email=someone@example.com')).toBe('/en/contact');
    expect(safePath('//evil.example.com')).toBe('');
    // An absolute URL is reduced to its path; the host is dropped rather than recorded, so a
    // forged value cannot put a foreign host into the events table.
    expect(safePath('https://example.com/x?token=secret')).toBe('/x');
    expect(safePath('/a\u0000b')).toBe('');
    expect(safePath('/' + 'a'.repeat(400)).length).toBeLessThanOrEqual(300);
  });

  it('keeps only a referring host, never a referring URL', () => {
    expect(safeReferrerHost('https://www.facebook.com/some/post?id=1')).toBe('www.facebook.com');
    expect(safeReferrerHost('not a url')).toBe('');
    expect(safeReferrerHost('javascript:alert(1)')).toBe('');
  });

  it('accepts only the entity types the CMS actually has', () => {
    expect(isEntityType('service')).toBe(true);
    expect(isEntityType('admin')).toBe(false);
    expect(isEntityType('inquiry')).toBe(false);
  });
});

describe('GP-06.3 consent mode and tags', () => {
  it('maps analytics and marketing separately, and denies personalization always', () => {
    expect(CONSENT_MODE_SIGNALS.analytics_storage).toBe('analytics');
    expect(CONSENT_MODE_SIGNALS.ad_storage).toBe('marketing');
    expect(CONSENT_MODE_SIGNALS.personalization_storage).toBe('always_denied');

    const analyticsOnly = consentModeState({ analytics: true, marketing: false });
    expect(analyticsOnly.analytics_storage).toBe('granted');
    expect(analyticsOnly.ad_storage).toBe('denied');
    expect(analyticsOnly.ad_user_data).toBe('denied');

    const marketingOnly = consentModeState({ analytics: false, marketing: true });
    expect(marketingOnly.analytics_storage).toBe('denied');
    expect(marketingOnly.ad_storage).toBe('granted');
  });

  it('defaults every optional signal to denied', () => {
    const snippet = consentModeDefaultSnippet();
    expect(snippet).toContain("'default'");
    expect(snippet).not.toMatch(/'granted'/);
    for (const signal of Object.keys(CONSENT_MODE_SIGNALS)) expect(snippet).toContain(signal);
  });

  it('escapes anything that reaches a snippet', () => {
    expect(jsString(`</script><img src=x onerror=alert(1)>`)).not.toContain('</script>');
    expect(jsString(`'"`)).not.toMatch(/['"]/);
    expect(consentModeUpdateSnippet({ analytics: true, marketing: false })).toContain("'update'");
  });

  it('returns no browser snippet for a server-side or signal-only destination', () => {
    expect(tagSnippet('meta_capi', 'anything')).toBeNull();
    expect(tagSnippet('google_consent_mode', 'anything')).toBeNull();
  });

  it('asks GA4 not to send its own page view', () => {
    const snippet = tagSnippet('ga4', 'G-ABCDEF1234') ?? '';
    expect(snippet).toContain('send_page_view');
    expect(snippet).toContain('false');
  });
});

describe('GP-06.3 delivery guard', () => {
  const original = process.env[LIVE_DELIVERY_ENV];
  afterEach(() => {
    if (original === undefined) delete process.env[LIVE_DELIVERY_ENV];
    else process.env[LIVE_DELIVERY_ENV] = original;
  });

  it('refuses live delivery outside production, whatever the variable says', () => {
    process.env[LIVE_DELIVERY_ENV] = 'enabled';
    expect(process.env.NODE_ENV).not.toBe('production');
    expect(liveDeliveryPermitted()).toBe(false);
    expect(transportFor()).toBe('mock');
  });

  it('refuses live delivery when the variable is anything but the exact opt-in', () => {
    for (const value of ['true', '1', 'yes', 'ENABLED', '']) {
      process.env[LIVE_DELIVERY_ENV] = value;
      expect(liveDeliveryPermitted()).toBe(false);
    }
  });
});

describe('GP-06.3 payloads carry no customer data', () => {
  it('builds a payload with no identifier of any kind', () => {
    const payload = buildPayload({
      destination: integration({ key: 'meta_capi', surface: 'server' }),
      event: 'lead_created',
      logicalEventId: 'lead_created:42',
      occurredAt: new Date('2026-12-15T06:00:00.000Z'),
    });
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toMatch(/email|phone|user_data|em|ph|first_name|last_name|address/i);
    expect(payload).not.toHaveProperty('user_data');
    // A stable digest, so the same logical event does not look like two events.
    expect(payloadDigest(payload)).toBe(payloadDigest({ ...payload }));
  });

  it('maps no event to a purchase or a revenue value on any destination', () => {
    for (const key of INTEGRATION_KEYS) {
      const map = DEFAULT_EVENT_MAP[key] as Record<string, string>;
      for (const [ours, theirs] of Object.entries(map)) {
        expect(theirs, `${key}: ${ours}`).not.toMatch(/purchase|revenue|value|subscribe/i);
      }
    }
  });
});
