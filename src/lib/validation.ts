import { z } from 'zod';
import { DEFAULT_INTENT, isIntent, parseInterest } from './crm/intents';
import { getDict, type Lang } from './i18n';
import { BUDGET_RANGES, CONTACT_METHODS, INQUIRY_STATUSES, SERVICE_ICONS } from './options';

const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map((o) => o.value) as [T[number]['value'], ...T[number]['value'][]];

// ---------- Public inquiry form (messages in the visitor's language) ----------
export function makeInquirySchema(lang: Lang) {
  const m = getDict(lang).validation;
  return z.object({
    name: z.string().trim().min(2, m.name).max(120, m.nameLong),
    email: z.string().trim().toLowerCase().max(200).email(m.email),
    phone: z
      .string()
      .trim()
      .min(6, m.phone)
      .max(30, m.phoneLong)
      .regex(/^[+\d\s()-]+$/, m.phoneChars),
    contact_method: z.enum(values(CONTACT_METHODS), { error: () => m.contactMethod }),
    service: z.string().trim().refine(
      (value) => value === 'other' || (/^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647),
      m.service,
    ),
    budget_range: z.enum(values(BUDGET_RANGES), { error: () => m.budget }),
    deadline: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => {
        if (v === null) return true;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000')) return false;
        const date = new Date(v);
        return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === v;
      }, m.deadline),
    description: z.string().trim().min(20, m.descriptionShort).max(5000, m.descriptionLong),

    // ---- GP-05 conversion context -------------------------------------------------
    //
    // All three are optional and all three are hidden fields: a visitor never types them,
    // they come from the call to action that brought them to the form. An absent or
    // unrecognised value degrades to the general consultation intent with no record
    // reference, which is exactly what a visitor who navigated to the homepage directly
    // should produce — so a stale or hand-edited link still submits a real lead.
    intent: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v && isIntent(v) ? v : DEFAULT_INTENT)),
    // `kind:id`, parsed and then checked against the database by the route.
    interest: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => parseInterest(v)),
    // Free text, capped, from the optional timeline box that some intents reveal.
    expected_timeline: z.string().trim().max(120).optional().transform((v) => v ?? ''),
  });
}

export type InquiryInput = z.infer<ReturnType<typeof makeInquirySchema>>;

// ---------- Admin: content ----------
/**
 * An HTML checkbox, which is absent from the form data when it is unchecked.
 *
 * `.optional()` is load-bearing. Under zod 3 a union containing `z.undefined()` also
 * satisfied a *missing* object key; under zod 4 it does not — a missing key is only
 * accepted by an optional schema or one with a default. Without it every "turn this off"
 * save was refused with a validation error about a field the owner never touched: hiding an
 * FAQ, deactivating a service, unpublishing a testimonial. Found by the GP-07 acceptance
 * run, which reproduced it through the real admin forms.
 */
const checkbox = z
  .union([z.literal('on'), z.literal('true'), z.literal(''), z.undefined(), z.null()])
  .optional()
  .transform((v) => v === 'on' || v === 'true');

const sortOrder = z.coerce.number().int().min(0).max(9999).default(0);

const text = (max: number) => z.string().trim().max(max).default('');

const lines = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 10),
  );

/** Empty input means "no price"; otherwise a whole number of taka. */
const optionalPrice = z
  .string()
  .trim()
  .default('')
  .refine((v) => v === '' || /^\d{1,9}$/.test(v), 'Starting price must be a whole number, without commas or symbols')
  .transform((v) => (v === '' ? null : Number(v)));

export const serviceSchema = z.object({
  title: z.string().trim().min(2, 'Service name is required').max(150),
  summary_bn: text(500),
  summary_en: text(500),
  features_bn: lines,
  features_en: lines,
  starting_price: optionalPrice,
  icon: z.enum(values(SERVICE_ICONS)).default('general'),
  sort_order: sortOrder,
  is_active: checkbox,
});

export const testimonialSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is required').max(120),
    role_bn: text(160),
    role_en: text(160),
    content_bn: text(1200),
    content_en: text(1200),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .refine((d) => d.content_bn.length >= 10 || d.content_en.length >= 10, {
    message: 'Write the review in Bangla or English (at least 10 characters)',
    path: ['content_bn'],
  });

export const faqSchema = z
  .object({
    question_bn: text(300),
    question_en: text(300),
    answer_bn: text(2000),
    answer_en: text(2000),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .refine((d) => (d.question_bn.length >= 5 && d.answer_bn.length >= 5) || (d.question_en.length >= 5 && d.answer_en.length >= 5), {
    message: 'Write the question and its answer in at least one language',
    path: ['question_bn'],
  });

export const inquiryUpdateSchema = z.object({
  status: z.enum(values(INQUIRY_STATUSES)),
  admin_note: z.string().max(5000).default(''),
});

export const passwordChangeSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    new_password: z.string().min(8, 'New password must be at least 8 characters').max(200),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'New passwords do not match',
    path: ['confirm_password'],
  });

/** Convert FormData into a plain object (first value per key). */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string' && !(key in out)) out[key] = value;
  }
  return out;
}

export function firstErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
