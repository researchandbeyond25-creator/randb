import { cookies } from 'next/headers';
import {
  CONSENT_COOKIE,
  UNRESOLVED,
  allows,
  readConsentCookie,
  type Category,
  type ConsentState,
} from './state';
import { consentSettings, currentPolicy, UNAVAILABLE_POLICY_VERSION, type ConsentPolicy, type ConsentSettings } from './store';

/**
 * The server's answer to "what may I do for this request?".
 *
 * Every optional collection path on the server goes through here, including the ones a
 * browser could otherwise claim permission for by sending a flag. The endpoint in
 * src/app/api/analytics/route.ts does not trust its request body on this question, and
 * neither does anything else.
 */

export type RequestConsent = {
  state: ConsentState;
  policy: ConsentPolicy | null;
  settings: ConsentSettings;
};

/**
 * Reads the request's consent, with the current policy and settings alongside it.
 *
 * When the policy cannot be read the version falls back to one no cookie can match, so
 * every decision becomes stale and every optional category denied. That is the intended
 * behaviour of a failure: a site that cannot tell what it published cannot claim somebody
 * agreed to it.
 */
export async function requestConsent(): Promise<RequestConsent> {
  const jar = await cookies();
  const raw = jar.get(CONSENT_COOKIE)?.value;

  let policy: ConsentPolicy | null = null;
  let settings: ConsentSettings;
  try {
    [policy, settings] = await Promise.all([currentPolicy(), consentSettings()]);
  } catch {
    return { state: UNRESOLVED, policy: null, settings: await safeSettings() };
  }

  const state = readConsentCookie(raw, {
    currentVersion: policy?.version ?? UNAVAILABLE_POLICY_VERSION,
    lifetimeDays: settings.consentLifetimeDays,
  });
  return { state, policy, settings };
}

async function safeSettings(): Promise<ConsentSettings> {
  try {
    return await consentSettings();
  } catch {
    const { DEFAULT_SETTINGS } = await import('./store');
    return DEFAULT_SETTINGS;
  }
}

/**
 * The gate. `false` means do not collect, do not load, do not deliver.
 *
 * It is a function rather than a boolean passed around because the answer has to be
 * recomputed at the moment of use: a delivery queued before a withdrawal must not go out
 * after it, and a value captured earlier in the request would say it may.
 */
export async function consentAllows(category: Category): Promise<boolean> {
  const { state } = await requestConsent();
  return allows(state, category);
}

/** Convenience for the two that matter. */
export async function analyticsAllowed(): Promise<boolean> {
  return consentAllows('analytics');
}

export async function marketingAllowed(): Promise<boolean> {
  return consentAllows('marketing');
}
