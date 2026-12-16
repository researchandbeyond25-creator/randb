import { describe, expect, it } from 'vitest';
import {
  TAG_EVENT,
  TAG_PARAM_KEYS,
  destinationPermitted,
  dispatchStep,
  isGoogleDestination,
  isSafePublicId,
  pickTagParams,
  tagPlan,
} from '@/lib/marketing/browser';
import { DEFAULT_EVENT_MAP, INTEGRATION_KEYS, publicConfig, type Integration } from '@/lib/marketing/registry';

/**
 * GP-06.3 / GAP-06-02 — what the browser runtime is allowed to load and send.
 *
 * The component executes this plan; these tests pin the plan. The two mistakes worth
 * catching are "loaded a host that is not ours to load" and "sent a property that was
 * never meant to leave the site", and both are decided here rather than in the DOM.
 */

const base: Integration = {
  key: 'meta_pixel',
  displayName: 'Meta Pixel',
  vendor: 'meta',
  surface: 'browser',
  requiredConsent: 'marketing',
  mode: 'live',
  publicId: '1234567890',
  credentialEnv: '',
  eventMap: DEFAULT_EVENT_MAP.meta_pixel as Record<string, string>,
  lastCheckedAt: null,
  lastCheckStatus: 'unknown',
  lastCheckDetail: '',
};

describe('script loading', () => {
  it('loads each browser destination from a literal vendor host', () => {
    for (const key of INTEGRATION_KEYS) {
      const plan = tagPlan(key, key === 'ga4' ? 'G-ABCDEF1234' : '1234567890');
      if (!plan?.script) continue;
      const url = new URL(plan.script);
      expect(url.protocol).toBe('https:');
      expect(['connect.facebook.net', 'www.googletagmanager.com']).toContain(url.hostname);
    }
  });

  it('has no script for the server-side and signal-only destinations', () => {
    expect(tagPlan('meta_capi', '123')).toBeNull();
    expect(tagPlan('google_consent_mode', '123')).toBeNull();
  });

  it('refuses an identifier that is not of the permitted shape', () => {
    expect(isSafePublicId('G-ABCDEF1234')).toBe(true);
    expect(isSafePublicId('123"></script><script>alert(1)</script>')).toBe(false);
    expect(isSafePublicId('')).toBe(false);
    expect(tagPlan('ga4', '"><script>')).toBeNull();
  });

  it('encodes the identifier into the query string', () => {
    const plan = tagPlan('ga4', 'G-ABCDEF1234');
    expect(plan?.script).toBe('https://www.googletagmanager.com/gtag/js?id=G-ABCDEF1234');
  });

  it('treats GA4 and Google Ads as one library so page views are not doubled', () => {
    expect(tagPlan('ga4', 'G-ABCDEF1234')?.script?.startsWith('https://www.googletagmanager.com/gtag/js')).toBe(true);
    expect(tagPlan('google_ads', 'AW-123456789')?.script?.startsWith('https://www.googletagmanager.com/gtag/js')).toBe(true);
    expect(isGoogleDestination('ga4')).toBe(true);
    expect(isGoogleDestination('meta_pixel')).toBe(false);
  });
});

describe('event dispatch', () => {
  const map = DEFAULT_EVENT_MAP.meta_pixel as Record<string, string>;

  it('carries the shared event id to Meta for cross-surface deduplication', () => {
    const step = dispatchStep({
      key: 'meta_pixel',
      publicId: '1234567890',
      eventMap: map,
      event: 'lead_created',
      eventId: 'abc-123',
    });
    expect(step).toEqual({ vendor: 'meta', event: 'Lead', eventId: 'abc-123' });
  });

  it('sends nothing for an event the destination does not map', () => {
    expect(
      dispatchStep({ key: 'meta_pixel', publicId: '1', eventMap: map, event: 'form_start', eventId: 'x' }),
    ).toBeNull();
    // Not approximated to the nearest standard event, which is the point.
    expect(
      dispatchStep({ key: 'meta_pixel', publicId: '1', eventMap: map, event: 'lead_converted', eventId: 'x' }),
    ).toBeNull();
  });

  it('maps an inquiry to Lead and never to a purchase', () => {
    for (const key of INTEGRATION_KEYS) {
      const values = Object.values(DEFAULT_EVENT_MAP[key] ?? {});
      expect(values.join(',')).not.toMatch(/purchase|revenue|value|subscribe/i);
    }
  });

  it('forwards only the narrow tag parameter list', () => {
    const picked = pickTagParams({
      locale: 'en',
      cta: 'hero_primary',
      email: 'someone@example.com',
      description: 'my research requirement',
      name: 'A Person',
      phone: '+8801700000000',
    });
    expect(picked).toEqual({ locale: 'en', cta: 'hero_primary' });
    expect(Object.keys(picked).every((key) => (TAG_PARAM_KEYS as readonly string[]).includes(key))).toBe(true);
  });

  it('truncates a parameter rather than forwarding an arbitrary string', () => {
    expect(pickTagParams({ cta: 'x'.repeat(500) }).cta).toHaveLength(64);
  });

  it('sends a GA4 event to the configured measurement id', () => {
    const step = dispatchStep({
      key: 'ga4',
      publicId: 'G-ABCDEF1234',
      eventMap: DEFAULT_EVENT_MAP.ga4 as Record<string, string>,
      event: 'lead_created',
      eventId: 'id-1',
      props: { locale: 'bn' },
    });
    expect(step).toEqual({ vendor: 'gtag', event: 'generate_lead', params: { locale: 'bn' }, sendTo: 'G-ABCDEF1234' });
  });
});

describe('permission', () => {
  it('permits nothing while the decision is unresolved or stale', () => {
    for (const status of ['unresolved', 'stale']) {
      expect(destinationPermitted('analytics', { status, analytics: true, marketing: true })).toBe(false);
      expect(destinationPermitted('marketing', { status, analytics: true, marketing: true })).toBe(false);
    }
  });

  it('keeps the two categories separate', () => {
    const analyticsOnly = { status: 'resolved', analytics: true, marketing: false };
    expect(destinationPermitted('analytics', analyticsOnly)).toBe(true);
    expect(destinationPermitted('marketing', analyticsOnly)).toBe(false);

    const marketingOnly = { status: 'resolved', analytics: false, marketing: true };
    expect(destinationPermitted('analytics', marketingOnly)).toBe(false);
    expect(destinationPermitted('marketing', marketingOnly)).toBe(true);
  });

  it('gives the browser nothing for a destination that is not live', () => {
    const permitted = { analytics: true, marketing: true };
    expect(publicConfig([{ ...base, mode: 'disabled' }], permitted)).toEqual([]);
    expect(publicConfig([{ ...base, mode: 'test' }], permitted)).toEqual([]);
    expect(publicConfig([{ ...base, publicId: '' }], permitted)).toEqual([]);
    expect(publicConfig([{ ...base, key: 'meta_capi', surface: 'server' }], permitted)).toEqual([]);
  });

  it('gives the browser the identifier and the mapping, and no credential', () => {
    const [tag] = publicConfig([{ ...base, credentialEnv: 'META_CAPI_ACCESS_TOKEN' }], { analytics: true, marketing: true });
    expect(tag).toEqual({
      key: 'meta_pixel',
      publicId: '1234567890',
      requiredConsent: 'marketing',
      eventMap: base.eventMap,
    });
    expect(JSON.stringify(tag)).not.toContain('ACCESS_TOKEN');
  });

  it('withholds a marketing destination from a visitor who allowed only analytics', () => {
    expect(publicConfig([base], { analytics: true, marketing: false })).toEqual([]);
    expect(publicConfig([{ ...base, key: 'ga4', requiredConsent: 'analytics' }], { analytics: true, marketing: false })).toHaveLength(1);
  });
});

describe('the in-page channel', () => {
  it('is a window event name, not an endpoint', () => {
    expect(TAG_EVENT).toBe('rb:event');
    expect(TAG_EVENT).not.toMatch(/^https?:|^\//);
  });
});
