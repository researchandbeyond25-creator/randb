import type { Category } from '@/lib/consent/state';
import type { IntegrationKey } from './registry';

/**
 * GP-06.3 — browser tag construction and Google Consent Mode.
 *
 * These are pure functions that return the text of a vendor snippet for a given published
 * identifier. They are the documented reference for what each vendor's own published
 * loader looks like — what a tag manager would paste — and they are **not** what the
 * running site executes.
 *
 * The site loads its tags through `src/lib/marketing/browser.ts` and
 * `src/components/site/marketing/TagRuntime.tsx`, which create a `<script src>` for the
 * vendor library and call the vendor's function from module code. Nothing evaluates a
 * string, so the site needs no `unsafe-inline` in `script-src`. Keep both in step: if a
 * vendor changes its loader, the snippet here and the plan there both have to move.
 *
 * Why build the snippet in code rather than store it: a text field whose contents end up
 * inside a `<script>` is a stored-XSS hole with a business justification attached. Here the
 * only variable part is the identifier, it is validated against a per-platform shape before
 * it is stored, and it is escaped again below. There is no field anywhere in GP-06 through
 * which an administrator can supply markup or JavaScript.
 */

/**
 * Escapes an identifier for a JavaScript string literal.
 *
 * The identifier has already been matched against `ID_SHAPES`, which admits only letters,
 * digits, dash, dot and underscore. This runs anyway: validation and escaping protect
 * against different mistakes, and the one that matters is somebody relaxing the pattern
 * later without remembering what reads it.
 */
export function jsString(value: string): string {
  return value.replace(/[\\'"<>&\u2028\u2029]/gu, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * Google Consent Mode signals.
 *
 * The mapping is one-way and explicit: our analytics permission drives the analytics
 * signal, our marketing permission drives the advertising signals, and neither is inferred
 * from the other. Everything optional defaults to 'denied' — which is what makes the
 * default command below safe to emit before any decision exists.
 *
 * This is the privacy-first basic strategy, not the "advanced" one: no cookieless ping is
 * sent before consent, because the tags themselves are not loaded before consent. GP-06
 * forbids pre-consent pings, and the way to honour that is not to configure them away but
 * to have nothing loaded that could send one.
 */
export const CONSENT_MODE_SIGNALS: Record<string, Category | 'always_denied'> = {
  analytics_storage: 'analytics',
  ad_storage: 'marketing',
  ad_user_data: 'marketing',
  ad_personalization: 'marketing',
  functionality_storage: 'strictly_necessary',
  security_storage: 'strictly_necessary',
  // Not sent, and not inferred from anything: personalization beyond advertising is
  // outside what this site asks about, so it stays denied rather than being mapped to the
  // nearest category.
  personalization_storage: 'always_denied',
};

export function consentModeState(permitted: { analytics: boolean; marketing: boolean }): Record<string, 'granted' | 'denied'> {
  const out: Record<string, 'granted' | 'denied'> = {};
  for (const [signal, category] of Object.entries(CONSENT_MODE_SIGNALS)) {
    out[signal] =
      category === 'strictly_necessary'
        ? 'granted'
        : category === 'analytics'
          ? permitted.analytics
            ? 'granted'
            : 'denied'
          : category === 'marketing'
            ? permitted.marketing
              ? 'granted'
              : 'denied'
            : 'denied';
  }
  return out;
}

/** The default command, with every optional signal denied. Safe before any decision. */
export function consentModeDefaultSnippet(): string {
  const denied = consentModeState({ analytics: false, marketing: false });
  return [
    'window.dataLayer=window.dataLayer||[];',
    'function gtag(){dataLayer.push(arguments);}',
    `gtag('consent','default',${JSON.stringify(denied)});`,
  ].join('');
}

/** The update command, issued when a decision is taken. */
export function consentModeUpdateSnippet(permitted: { analytics: boolean; marketing: boolean }): string {
  return `gtag('consent','update',${JSON.stringify(consentModeState(permitted))});`;
}

/**
 * The vendor snippets.
 *
 * Each is the published loader for that platform with the identifier substituted. They are
 * returned as strings rather than mounted, and nothing in this batch mounts them.
 */
export function tagSnippet(key: IntegrationKey, publicId: string): string | null {
  const id = jsString(publicId);
  switch (key) {
    case 'meta_pixel':
      return [
        "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};",
        "if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;",
        "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');",
        `fbq('init','${id}');fbq('track','PageView');`,
      ].join('');
    case 'ga4':
      return [
        'window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}',
        "gtag('js',new Date());",
        // send_page_view is off: this system sends page views itself, and leaving the
        // automatic one on would count every view twice.
        `gtag('config','${id}',{send_page_view:false});`,
      ].join('');
    case 'google_ads':
      return [
        'window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}',
        `gtag('config','${id}');`,
      ].join('');
    case 'gtm':
      return [
        "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});",
        "var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;",
        "j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);",
        `})(window,document,'script','dataLayer','${id}');`,
      ].join('');
    case 'meta_capi':
    case 'google_consent_mode':
      // Server-side, and signal mapping, respectively. Neither has a loader.
      return null;
  }
}

/**
 * The external origins each browser destination would contact.
 *
 * Kept here so the content-security-policy note in the activation checklist is derived from
 * the same list the loader uses, rather than from somebody's memory of it. Nothing in this
 * batch adds any of these to a policy: no destination is live, so none is needed yet.
 */
export const TAG_ORIGINS: Partial<Record<IntegrationKey, string[]>> = {
  meta_pixel: ['https://connect.facebook.net', 'https://www.facebook.com'],
  ga4: ['https://www.googletagmanager.com', 'https://www.google-analytics.com'],
  gtm: ['https://www.googletagmanager.com'],
  google_ads: ['https://www.googletagmanager.com', 'https://www.googleadservices.com'],
};
