/**
 * GP-05 — lead-level campaign attribution.
 *
 * The website already carried UTM parameters from page to page and language to language
 * (src/lib/campaign.ts), and the inquiry form already appended them to its POST. What was
 * missing was the last step: nothing stored them, so a paid click that became a customer
 * looked exactly like a direct visit. This module is that step, and nothing more.
 *
 * **What it is not.** There is no cookie, no local-storage value, no visitor id, no
 * cross-session stitching and no fingerprint. Attribution here is a property of a lead,
 * captured from the request that created it. First-touch sessions, click IDs and consent
 * controlled tracking are GP-06's work and need the consent infrastructure that does not
 * exist yet.
 *
 * **Everything here is untrusted input.** A UTM value is whatever an attacker put in a
 * link they sent somebody. Each one is length-capped, stripped of control characters, and
 * stored as text that is only ever rendered as text — never interpolated into SQL, a URL,
 * or HTML.
 */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

/** How the source was determined. The distinction GP-05 exists to preserve. */
export type Provenance = 'campaign' | 'referrer' | 'direct' | 'manual' | 'unknown';

export const PROVENANCE_LABELS: Record<Provenance, string> = {
  campaign: 'Campaign link',
  referrer: 'Referring site',
  direct: 'Opened directly',
  manual: 'Entered by an administrator',
  unknown: 'Not captured',
};

export const PROVENANCE_MEANING: Record<Provenance, string> = {
  campaign: 'The visitor arrived on a link carrying campaign parameters.',
  referrer: 'No campaign parameters, but the browser reported which site they came from.',
  direct: 'Neither campaign parameters nor a referring site — typed, bookmarked, or from an app that sends no referrer.',
  manual: 'Recorded by an administrator after the fact, not observed by the website.',
  unknown: 'This lead arrived before the website captured attribution. It is not known to be direct traffic.',
};

/** Lead-level source, stored on the inquiry for filtering. */
export type LeadSource = 'campaign' | 'referral' | 'direct' | 'manual' | 'unknown';

export const SOURCE_LABELS: Record<LeadSource, string> = {
  campaign: 'Campaign',
  referral: 'Referral',
  direct: 'Direct',
  manual: 'Added by hand',
  unknown: 'Not tracked',
};

export type Attribution = {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  referrer_host: string;
  landing_path: string;
  submit_path: string;
  provenance: Provenance;
};

export const EMPTY_ATTRIBUTION: Attribution = {
  utm_source: '',
  utm_medium: '',
  utm_campaign: '',
  utm_content: '',
  utm_term: '',
  referrer_host: '',
  landing_path: '',
  submit_path: '',
  provenance: 'unknown',
};

const MAX_UTM = 150;

/**
 * Cleans one campaign value.
 *
 * Control characters are removed rather than the value rejected: a stray tab from a
 * copy-pasted link should not lose a real campaign name. Anything longer than the cap is
 * truncated for the same reason — the first 150 characters of a long campaign name are
 * still the campaign.
 */
export function cleanUtm(raw: unknown): string {
  if (typeof raw !== 'string') return '';
   
  const stripped = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return stripped.slice(0, MAX_UTM);
}

/**
 * The host of a referring URL, or ''.
 *
 * Only the host is kept. A full referrer URL can carry a search query, a session token or
 * a path that identifies a person, and none of that is needed to know that a lead came
 * from a particular site. Same-site referrers are dropped: this website sending a visitor
 * to its own form is not a referral.
 */
export function cleanReferrerHost(raw: unknown, selfHost?: string): string {
  if (typeof raw !== 'string' || raw === '') return '';
  let host: string;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    host = url.hostname.toLowerCase();
  } catch {
    return '';
  }
  if (!host || host.length > 253) return '';
  if (selfHost && host === selfHost.toLowerCase()) return '';
  // A hostname, nothing else. Anything with a slash, space or @ in it is not one.
  if (!/^[a-z0-9.-]+$/.test(host)) return '';
  return host;
}

/**
 * A same-site path, or ''.
 *
 * Paths are kept because "which page were they on when they enquired" is useful and
 * harmless. Query strings are dropped entirely: that is where tokens and personal data
 * live, and keeping the path answers the question without them.
 */
export function cleanPath(raw: unknown): string {
  if (typeof raw !== 'string' || raw === '') return '';
  let path = raw;
  // Accept a full URL and reduce it to its path, so a caller may pass either.
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return '';
    }
  }
  if (!path.startsWith('/')) return '';
  // Drop the query and the fragment, then cap.
  path = path.split(/[?#]/)[0];
   
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return '';
  // Reject a protocol-relative value, which would be an off-site URL in path clothing.
  if (path.startsWith('//')) return '';
  return path.slice(0, 300);
}

/**
 * Builds a lead's attribution from one request.
 *
 * `known` lets a caller pass attribution the form had already collected on an earlier
 * page; a present value is never replaced by an empty one, which is the rule that keeps a
 * campaign from being lost when the visitor switches language or reads the privacy policy
 * before submitting.
 */
export function captureAttribution(input: {
  params: URLSearchParams | Record<string, string | string[] | undefined>;
  referrer?: string | null;
  selfHost?: string;
  landingPath?: string | null;
  submitPath?: string | null;
  known?: Partial<Attribution>;
}): Attribution {
  const read = (key: string): string => {
    if (input.params instanceof URLSearchParams) return cleanUtm(input.params.get(key));
    const value = input.params[key];
    return cleanUtm(Array.isArray(value) ? value[0] : value);
  };

  const out: Attribution = { ...EMPTY_ATTRIBUTION };
  for (const key of UTM_KEYS) {
    out[key] = read(key) || cleanUtm(input.known?.[key]);
  }
  out.referrer_host = cleanReferrerHost(input.referrer, input.selfHost) || cleanUtm(input.known?.referrer_host);
  out.landing_path = cleanPath(input.landingPath) || cleanPath(input.known?.landing_path);
  out.submit_path = cleanPath(input.submitPath) || cleanPath(input.known?.submit_path);

  out.provenance = provenanceOf(out);
  return out;
}

/**
 * Which kind of evidence the attribution rests on.
 *
 * `direct` is only claimed when the website actually observed a visit with no campaign
 * parameters and no referrer — which requires knowing the page they landed on or
 * submitted from. With no observation at all the answer is `unknown`, because "we did not
 * measure it" and "they came directly" are different statements and the campaign report
 * must not merge them.
 */
export function provenanceOf(a: Pick<Attribution, UtmKey | 'referrer_host' | 'landing_path' | 'submit_path'>): Provenance {
  if (UTM_KEYS.some((key) => a[key] !== '')) return 'campaign';
  if (a.referrer_host !== '') return 'referrer';
  if (a.landing_path !== '' || a.submit_path !== '') return 'direct';
  return 'unknown';
}

/** The lead-level source that goes on the inquiry row. */
export function sourceFor(provenance: Provenance): LeadSource {
  if (provenance === 'campaign') return 'campaign';
  if (provenance === 'referrer') return 'referral';
  if (provenance === 'direct') return 'direct';
  if (provenance === 'manual') return 'manual';
  return 'unknown';
}

/**
 * A short, human description of where a lead came from, for a list cell.
 *
 * Never invents a source: with nothing captured it says so.
 */
export function sourceDetailFor(a: Attribution): string {
  if (a.provenance === 'campaign') {
    const parts = [a.utm_source, a.utm_medium].filter(Boolean);
    return parts.length ? parts.join(' / ') : a.utm_campaign;
  }
  if (a.provenance === 'referrer') return a.referrer_host;
  if (a.provenance === 'direct') return a.landing_path || '';
  return '';
}

/** Whether a stored row holds anything worth showing. */
export function hasAttribution(a: Attribution | null): boolean {
  if (!a) return false;
  return a.provenance !== 'unknown';
}

/**
 * The campaign string to carry through internal links, rebuilt from captured values.
 *
 * Reuses the same five keys as `campaignQuery` so the two cannot disagree about which
 * parameters travel.
 */
export function campaignParams(a: Partial<Attribution>): string {
  const params = new URLSearchParams();
  for (const key of UTM_KEYS) {
    const value = cleanUtm(a[key]);
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}
