import { query, queryOne } from '@/lib/db';
import type { EventName } from '@/lib/analytics/events';

/**
 * GP-06.3 — the advertising and analytics adapter registry.
 *
 * Six destinations, every one of them disabled. What is built here is the shape of an
 * integration — its configuration, its event mapping, its consent requirement and its
 * delivery record — not a connection to anybody's advertising account.
 *
 * The credential rule is structural rather than procedural, and it is the most important
 * thing in this file: **no column and no field here holds a secret.** `credentialEnv` is
 * the NAME of the environment variable the server would read a token from. The admin
 * interface reports whether that variable is set and never what it contains, and
 * `publicConfig()` — the only function whose output is allowed anywhere near a browser —
 * returns the published identifier and nothing else.
 *
 * `YouTube` is deliberately absent as a destination. YouTube advertising is measured
 * through Google Ads conversion tracking and campaign parameters; there is no separate
 * YouTube pixel, and inventing a row for one would misdescribe the platform.
 */

export const INTEGRATION_KEYS = [
  'meta_pixel',
  'meta_capi',
  'ga4',
  'gtm',
  'google_ads',
  'google_consent_mode',
] as const;
export type IntegrationKey = (typeof INTEGRATION_KEYS)[number];

export function isIntegrationKey(value: unknown): value is IntegrationKey {
  return typeof value === 'string' && (INTEGRATION_KEYS as readonly string[]).includes(value);
}

export type IntegrationMode = 'disabled' | 'test' | 'live';

export type Integration = {
  key: IntegrationKey;
  displayName: string;
  vendor: string;
  surface: 'browser' | 'server' | 'both';
  requiredConsent: 'analytics' | 'marketing';
  mode: IntegrationMode;
  publicId: string;
  credentialEnv: string;
  eventMap: Record<string, string>;
  lastCheckedAt: string | null;
  lastCheckStatus: string;
  lastCheckDetail: string;
};

/**
 * How each destination names the events this system records.
 *
 * The mappings that matter are the ones that are deliberately *not* made:
 *
 *   * An inquiry is never mapped to `Purchase`. It is a request for a consultation; a
 *     purchase event would tell the platform money changed hands.
 *   * `lead_qualified` and `lead_converted` are not mapped to a standard purchase event
 *     either. A converted lead in this CRM means an administrator marked it converted — it
 *     is not a confirmed payment, and GP-06 says so in as many words.
 *   * There is no revenue or value field in any mapping, because there is no revenue
 *     figure in this database.
 */
export const DEFAULT_EVENT_MAP: Record<IntegrationKey, Partial<Record<EventName, string>>> = {
  meta_pixel: {
    page_view: 'PageView',
    service_view: 'ViewContent',
    product_view: 'ViewContent',
    project_view: 'ViewContent',
    case_study_view: 'ViewContent',
    contact_link_click: 'Contact',
    lead_created: 'Lead',
  },
  meta_capi: {
    lead_created: 'Lead',
    lead_qualified: 'Lead',
  },
  ga4: {
    page_view: 'page_view',
    service_view: 'view_item',
    product_view: 'view_item',
    project_view: 'view_item',
    case_study_view: 'view_item',
    cta_click: 'select_content',
    lead_created: 'generate_lead',
  },
  gtm: {},
  google_ads: {
    lead_created: 'conversion',
    lead_qualified: 'conversion',
    lead_converted: 'conversion',
  },
  google_consent_mode: {},
};

type Row = {
  key: IntegrationKey;
  display_name: string;
  vendor: string;
  surface: 'browser' | 'server' | 'both';
  required_consent: 'analytics' | 'marketing';
  mode: IntegrationMode;
  public_id: string;
  credential_env: string;
  event_map: Record<string, string>;
  last_checked_at: Date | null;
  last_check_status: string;
  last_check_detail: string;
};

function toIntegration(row: Row): Integration {
  return {
    key: row.key,
    displayName: row.display_name,
    vendor: row.vendor,
    surface: row.surface,
    requiredConsent: row.required_consent,
    mode: row.mode,
    publicId: row.public_id,
    credentialEnv: row.credential_env,
    /**
     * The stored map, or the default for this destination.
     *
     * Migration 0007 creates every row with an empty `event_map`, and nothing ever filled
     * it: `DEFAULT_EVENT_MAP` lived in this file, was unit-tested here, and was read by
     * nobody. The effect was quiet and total — the browser tag initialised and then sent
     * nothing, every server delivery reported "not mapped", and both admin screens listed
     * no mappings at all while the documentation described them in detail. The end-to-end
     * spec found it by asking for the one thing a unit test could not: whether a real
     * browser actually sent the event.
     *
     * The fallback is in code rather than in a migration so there is one source of truth
     * for what an event means at each destination, and so the shipped rows need no
     * rewrite. A non-empty stored map still wins, which keeps the column useful as a
     * deliberate per-installation override.
     */
    eventMap:
      row.event_map && Object.keys(row.event_map).length > 0
        ? row.event_map
        : ((DEFAULT_EVENT_MAP[row.key] ?? {}) as Record<string, string>),
    lastCheckedAt: row.last_checked_at?.toISOString() ?? null,
    lastCheckStatus: row.last_check_status,
    lastCheckDetail: row.last_check_detail,
  };
}

export async function listIntegrations(): Promise<Integration[]> {
  const rows = await query<Row>(
    `SELECT key, display_name, vendor, surface, required_consent, mode, public_id,
            credential_env, event_map, last_checked_at, last_check_status, last_check_detail
       FROM marketing_integrations ORDER BY vendor, display_name`,
  );
  return rows.map(toIntegration);
}

export async function getIntegration(key: IntegrationKey): Promise<Integration | null> {
  const row = await queryOne<Row>(
    `SELECT key, display_name, vendor, surface, required_consent, mode, public_id,
            credential_env, event_map, last_checked_at, last_check_status, last_check_detail
       FROM marketing_integrations WHERE key = $1`,
    [key],
  );
  return row ? toIntegration(row) : null;
}

/**
 * Whether the server-side credential exists — never what it is.
 *
 * Returns a boolean and a masked hint ("set, 41 characters"), which is enough for an
 * administrator to tell a missing token from a present one and useless to anybody reading
 * a screenshot. There is no function in this codebase that returns the value itself to a
 * page, a response or a log.
 */
export function credentialPresence(integration: Integration): { required: boolean; present: boolean; hint: string } {
  if (!integration.credentialEnv) return { required: false, present: false, hint: 'No server-side credential needed.' };
  const value = process.env[integration.credentialEnv];
  if (!value) return { required: true, present: false, hint: `${integration.credentialEnv} is not set.` };
  return { required: true, present: true, hint: `${integration.credentialEnv} is set (${value.length} characters).` };
}

/**
 * The only shape of integration data allowed to reach a browser.
 *
 * Note what is not in it: no credential, no environment variable name, no diagnostic text,
 * and nothing for a destination that is not both enabled and permitted.
 */
export type PublicTagConfig = {
  key: IntegrationKey;
  publicId: string;
  requiredConsent: 'analytics' | 'marketing';
  /**
   * The event mapping, which the browser runtime needs in order to send anything at all.
   * Not a secret: it is the vendor's own event vocabulary, and it is the thing an owner
   * is most likely to want to check against what the dashboard claims.
   */
  eventMap: Record<string, string>;
};

export function publicConfig(integrations: Integration[], permitted: { analytics: boolean; marketing: boolean }): PublicTagConfig[] {
  return integrations
    .filter((item) => item.mode === 'live' && item.surface !== 'server' && item.publicId !== '')
    .filter((item) => (item.requiredConsent === 'marketing' ? permitted.marketing : permitted.analytics))
    .map((item) => ({
      key: item.key,
      publicId: item.publicId,
      requiredConsent: item.requiredConsent,
      eventMap: item.eventMap,
    }));
}

/**
 * Validates a configuration locally, without contacting the vendor.
 *
 * It checks the shape of the published identifier and whether the credential exists. It
 * cannot and does not check that a platform accepts them — that needs a real authorized
 * test against a real account, which is outside this batch, and the diagnostics screen says
 * so rather than implying this result means more than it does.
 */
export function checkConfiguration(integration: Integration): { status: 'ok' | 'incomplete' | 'invalid' | 'disabled'; detail: string } {
  if (integration.mode === 'disabled') {
    return { status: 'disabled', detail: 'Switched off. Nothing is loaded and nothing is delivered.' };
  }
  const shape = ID_SHAPES[integration.key];
  if (shape && integration.publicId && !shape.pattern.test(integration.publicId)) {
    return { status: 'invalid', detail: `The identifier does not look like ${shape.describe}.` };
  }
  if (shape && !integration.publicId) {
    return { status: 'incomplete', detail: `No identifier yet. Expected ${shape.describe}.` };
  }
  const credential = credentialPresence(integration);
  if (credential.required && !credential.present) {
    return { status: 'incomplete', detail: credential.hint };
  }
  return {
    status: 'ok',
    detail: 'Shape and credential presence look right. This does not prove the platform accepts them.',
  };
}

/**
 * What each platform's published identifier looks like.
 *
 * Used to reject a mistake early, and — just as usefully — to reject a secret pasted into
 * the wrong box: an access token matches none of these.
 */
export const ID_SHAPES: Partial<Record<IntegrationKey, { pattern: RegExp; describe: string }>> = {
  meta_pixel: { pattern: /^\d{10,20}$/, describe: 'a numeric Meta pixel id' },
  ga4: { pattern: /^G-[A-Z0-9]{6,12}$/, describe: 'a GA4 measurement id such as G-XXXXXXXXXX' },
  gtm: { pattern: /^GTM-[A-Z0-9]{4,10}$/, describe: 'a container id such as GTM-XXXXXXX' },
  google_ads: { pattern: /^AW-\d{6,15}$/, describe: 'a Google Ads conversion id such as AW-123456789' },
};
