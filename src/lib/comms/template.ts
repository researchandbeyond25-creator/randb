import { escapeHtml } from '../mail';

/**
 * GP-07.3 — bilingual email templates, rendered safely.
 *
 * ## Why there is no template engine here
 *
 * A template engine evaluates expressions. Anything that evaluates expressions, given an
 * editable template and an administrator who can edit it, is a way to run code on the
 * server from a text box in the admin panel. This renderer does one thing: it replaces
 * `{{name}}` with a value from a fixed registry. There is no `{{#if}}`, no property path,
 * no function call and no filter, because none of those can be added without adding a
 * parser, and a parser is the thing being avoided.
 *
 * A placeholder the registry does not define is an error, not an empty string. An owner who
 * writes `{{client_phone}}` has made a mistake worth telling them about, and silently
 * rendering nothing would send a customer a sentence with a hole in it.
 *
 * ## What is escaped, and where
 *
 * The stored template is plain text. The text part of the message is substituted as-is,
 * because text is text. The HTML part escapes *every* substituted value and the template's
 * own text, so a customer whose name contains `<` cannot inject markup into a message about
 * themselves, and a template cannot carry a `<script>` even if somebody pasted one in.
 *
 * ## Header injection
 *
 * A subject line is a header. A newline in a header ends it and starts another, which is how
 * an injected `Bcc:` gets added to a message. `renderTemplate` strips CR and LF from the
 * subject and from every value substituted into it, and `sanitizeHeaderValue` is what the
 * send path uses for the recipient address as well.
 */

export type PlaceholderKey =
  | 'lead_name'
  | 'ref_code'
  | 'service_title'
  | 'message'
  | 'sender_name'
  | 'business_name';

/**
 * The approved registry.
 *
 * Deliberately small, and deliberately free of anything a customer did not already give the
 * business in their own enquiry. There is no placeholder for a phone number, a budget, a
 * deadline or an enquiry description: a template is written once and used for many people,
 * and a field that appears in every message is a field that leaves the system in every
 * message. `message` is where the specific, human part of a reply goes.
 */
export const PLACEHOLDERS: Record<PlaceholderKey, { label: string; hint: string }> = {
  lead_name: { label: 'Customer name', hint: 'The name on the enquiry.' },
  ref_code: { label: 'Reference', hint: 'The enquiry reference, e.g. RB-2026-0041.' },
  service_title: { label: 'Service', hint: 'What they enquired about, if anything specific.' },
  message: { label: 'Your message', hint: 'The part you write for this one person.' },
  sender_name: { label: 'Your name', hint: 'The administrator sending the message.' },
  business_name: { label: 'Business name', hint: 'From the CMS settings.' },
};

export const PLACEHOLDER_KEYS = Object.keys(PLACEHOLDERS) as PlaceholderKey[];

export type TemplateContext = Record<PlaceholderKey, string>;

const TOKEN = /\{\{\s*([a-z_]{1,40})\s*\}\}/g;

/** Every `{{token}}` in a piece of template text, in the order it appears, without repeats. */
export function placeholdersIn(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(TOKEN)) {
    if (!found.includes(match[1])) found.push(match[1]);
  }
  return found;
}

/** Placeholders a template uses that the registry does not define. */
export function unknownPlaceholders(text: string): string[] {
  return placeholdersIn(text).filter((key) => !(key in PLACEHOLDERS));
}

/**
 * Removes anything that would end a header and start another.
 *
 * Also collapses the whitespace left behind, so a stripped newline does not leave a subject
 * reading "Following up on your request  RB-2026-0041".
 */
export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

// A control character has no business in a message body and is a common way to confuse a
// downstream parser. Tab and newline are kept; everything else in the C0/C1 ranges goes.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

function substitute(text: string, context: TemplateContext, transform: (value: string) => string): string {
  return text.replace(TOKEN, (whole, key: string) => {
    if (!(key in PLACEHOLDERS)) return whole;
    return transform(context[key as PlaceholderKey] ?? '');
  });
}

export type RenderedTemplate = {
  subject: string;
  text: string;
  html: string;
  /** Placeholders used by the template that the registry does not define. */
  unknown: string[];
  /** Registry placeholders the template used for which the context had no value. */
  empty: string[];
};

/**
 * Renders one template against one context.
 *
 * Returns the problems rather than throwing, because every caller — the preview, the
 * validation on save, and the send path — wants to show them. The send path refuses to
 * send when `unknown` is non-empty; the preview shows them in red.
 */
export function renderTemplate(input: {
  subject: string;
  body: string;
  context: TemplateContext;
}): RenderedTemplate {
  const subject = sanitizeHeaderValue(
    substitute(input.subject, input.context, (value) => sanitizeHeaderValue(value)),
  ).slice(0, 300);

  const text = substitute(input.body, input.context, (value) => value.replace(CONTROL, '')).slice(0, 20_000);

  // The HTML part is built from the escaped text, not from a second template. One source
  // for the words means the two parts of the message can never say different things.
  const html = htmlFromText(text);

  const used = [...new Set([...placeholdersIn(input.subject), ...placeholdersIn(input.body)])];
  return {
    subject,
    text,
    html,
    unknown: used.filter((key) => !(key in PLACEHOLDERS)),
    empty: used.filter((key) => key in PLACEHOLDERS && !(input.context[key as PlaceholderKey] ?? '').trim()),
  };
}

/**
 * A minimal HTML part: escaped text with paragraph breaks.
 *
 * No images, no links, no tracking pixel. A link in an email that was composed in an admin
 * text box is a link nobody reviewed, and a pixel is tracking a person who never consented
 * to it.
 */
export function htmlFromText(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => escapeHtml(block.replace(CONTROL, '')).replace(/\n/g, '<br />'))
    .filter((block) => block.trim() !== '')
    .map((block) => `<p style="margin:0 0 14px;line-height:1.7">${block}</p>`)
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#eef1f8;padding:24px;font-family:Arial,sans-serif;color:#10193a"><div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px;border:1px solid #dce2ef;font-size:15px">${paragraphs}</div></body></html>`;
}

/**
 * Whether a template is fit to be saved, with the reason when it is not.
 *
 * Shape only — the registry check is the part that matters, and it is the part an owner
 * cannot reason about from the text box.
 */
export function validateTemplate(input: { subject: string; body: string }): string | null {
  if (!input.subject.trim()) return 'A subject is required.';
  if (!input.body.trim()) return 'A message body is required.';
  if (input.subject.length > 200) return 'The subject is longer than 200 characters.';
  if (input.body.length > 20_000) return 'The body is longer than 20,000 characters.';
  if (/[\r\n]/.test(input.subject)) return 'A subject cannot contain a line break.';

  const unknown = [...new Set([...unknownPlaceholders(input.subject), ...unknownPlaceholders(input.body)])];
  if (unknown.length) {
    return `This template uses ${unknown.map((k) => `{{${k}}}`).join(', ')}, which ${
      unknown.length === 1 ? 'is not an approved placeholder' : 'are not approved placeholders'
    }. Use only the placeholders listed beside the editor.`;
  }
  // `<` is not forbidden in prose, but a tag is not prose, and a stored tag would be a
  // standing invitation to render the body as HTML somewhere later.
  if (/<\s*(script|iframe|object|embed|style|link|meta)\b/i.test(input.body)) {
    return 'A template is plain text. Remove the HTML tag from the body.';
  }
  return null;
}
