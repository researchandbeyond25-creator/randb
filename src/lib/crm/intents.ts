import type { Lang } from '../i18n';

/**
 * GP-05 — conversion intents and the record a lead is about.
 *
 * One inquiry form serves every call to action on the website. What differs between "Book
 * a consultation" on the homepage and "Ask about a similar project" on a project page is
 * not the form — it is two facts, the intent and the record, which travel in the URL and
 * are validated on the server before they are stored.
 *
 * Building a separate form per entity was the alternative, and it would have meant six
 * copies of the validation, the rate limiting, the honeypot, the reference code and the
 * acknowledgement email, each free to drift.
 */

export type Intent = {
  value: string;
  /** For the admin panel. */
  label: string;
  /** What the form says above the fields, in the visitor's language. */
  bn: string;
  en: string;
  /** Which extra field the form reveals for this intent, if any. */
  reveals?: 'timeline' | 'budget';
};

export const INTENTS = [
  {
    value: 'consultation',
    label: 'General consultation',
    bn: 'ফ্রি কনসালটেশন',
    en: 'Free consultation',
  },
  {
    value: 'service-inquiry',
    label: 'Service inquiry',
    bn: 'সার্ভিস সম্পর্কে জানতে চাই',
    en: 'Enquiry about a service',
    reveals: 'budget',
  },
  {
    value: 'project-discussion',
    label: 'Project discussion',
    bn: 'প্রজেক্ট নিয়ে আলোচনা',
    en: 'Discuss a project',
    reveals: 'timeline',
  },
  {
    value: 'quotation',
    label: 'Quotation request',
    bn: 'কোটেশন চাই',
    en: 'Request a quotation',
    reveals: 'budget',
  },
  {
    value: 'product-inquiry',
    label: 'Product inquiry',
    bn: 'প্রোডাক্ট সম্পর্কে জানতে চাই',
    en: 'Enquiry about a product',
  },
  {
    value: 'product-demo',
    label: 'Product demonstration',
    bn: 'ডেমো দেখতে চাই',
    en: 'Request a demonstration',
  },
  {
    value: 'similar-project',
    label: 'Similar project',
    bn: 'এরকম একটি প্রজেক্ট চাই',
    en: 'I want something like this',
    reveals: 'timeline',
  },
  {
    value: 'other',
    label: 'Other request',
    bn: 'অন্য কিছু',
    en: 'Something else',
  },
] as const satisfies readonly Intent[];

export type IntentValue = (typeof INTENTS)[number]['value'];

export const DEFAULT_INTENT: IntentValue = 'consultation';

export function isIntent(value: unknown): value is IntentValue {
  return typeof value === 'string' && INTENTS.some((i) => i.value === value);
}

export function intentOf(value: string): Intent {
  return INTENTS.find((i) => i.value === value) ?? INTENTS[INTENTS.length - 1];
}

export function intentLabel(value: string): string {
  return INTENTS.find((i) => i.value === value)?.label ?? value;
}

export function intentHeadline(value: string, lang: Lang): string {
  const intent = intentOf(value);
  return lang === 'bn' ? intent.bn : intent.en;
}

// ---------- the record a lead is about ----------

/**
 * The four entity kinds a visitor can arrive from, with the table each lives in and the
 * field that holds its name.
 *
 * `table` is used to build SQL, so it is never taken from user input: a request names one
 * of these four keys, and the key selects the table. A request that names anything else
 * resolves to nothing and the lead is stored without a record reference.
 */
export const INTEREST_KINDS = {
  service: {
    table: 'services',
    label: 'Service',
    // A service is public when it is active; it has no snapshot lifecycle of its own.
    titleSql: "COALESCE(NULLIF(title_en, ''), title)",
    publishedSql: 'is_active',
    adminPath: '/admin/services',
    publicPath: '/services',
  },
  product: {
    table: 'products',
    label: 'Product',
    titleSql: "COALESCE(NULLIF(name_en, ''), name_bn)",
    // The GP-04 rule: a record is public only when its snapshot exists.
    publishedSql: "status = 'published' AND published_snapshot IS NOT NULL",
    adminPath: '/admin/content/products',
    publicPath: '/products',
  },
  project: {
    table: 'projects',
    label: 'Project',
    titleSql: "COALESCE(NULLIF(title_en, ''), title_bn)",
    publishedSql: "status = 'published' AND published_snapshot IS NOT NULL",
    adminPath: '/admin/content/projects',
    publicPath: '/projects',
  },
  case_study: {
    table: 'case_studies',
    label: 'Case study',
    titleSql: "COALESCE(NULLIF(title_en, ''), title_bn)",
    publishedSql: "status = 'published' AND published_snapshot IS NOT NULL",
    adminPath: '/admin/content/case-studies',
    publicPath: '/case-studies',
  },
} as const;

export type InterestKind = keyof typeof INTEREST_KINDS;

export function isInterestKind(value: unknown): value is InterestKind {
  return typeof value === 'string' && Object.hasOwn(INTEREST_KINDS, value);
}

export function interestKindLabel(value: string): string {
  return isInterestKind(value) ? INTEREST_KINDS[value].label : value;
}

/**
 * Parses the compact `interest` query parameter, `kind:id`.
 *
 * One parameter rather than two so a CTA href stays short and a half-copied link cannot
 * produce a kind without an id. Returns null for anything malformed — never a partial
 * value, because a partial reference would be stored as a reference to nothing.
 */
export function parseInterest(raw: unknown): { kind: InterestKind; id: number } | null {
  if (typeof raw !== 'string' || raw.length > 40) return null;
  const [kind, id] = raw.split(':');
  if (!isInterestKind(kind)) return null;
  if (!/^[1-9]\d{0,8}$/.test(id ?? '')) return null;
  return { kind, id: Number(id) };
}

export function interestParam(kind: InterestKind, id: number): string {
  return `${kind}:${id}`;
}

/**
 * The public link that opens the inquiry form with context already set.
 *
 * Campaign parameters come first and the fragment last, because a fragment must end a
 * URL; passing the campaign string through unchanged is what keeps a paid click's
 * attribution attached across the hop from a detail page to the form.
 */
export function inquiryHref(opts: {
  lang: Lang;
  intent: IntentValue;
  interest?: { kind: InterestKind; id: number } | null;
  campaign?: string;
}): string {
  const base = opts.lang === 'en' ? '/en' : '/';
  const params = new URLSearchParams();
  if (opts.intent !== DEFAULT_INTENT) params.set('intent', opts.intent);
  if (opts.interest) params.set('interest', interestParam(opts.interest.kind, opts.interest.id));
  // The campaign string arrives as "?utm_source=…"; merge rather than append a second "?".
  if (opts.campaign) {
    for (const [key, value] of new URLSearchParams(opts.campaign.replace(/^\?/, ''))) params.set(key, value);
  }
  const query = params.toString();
  return `${base}${query ? `?${query}` : ''}#inquiry`;
}
