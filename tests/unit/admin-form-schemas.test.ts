import { describe, expect, it } from 'vitest';
import { faqSchema, serviceSchema, testimonialSchema, formToObject } from '@/lib/validation';

/**
 * The admin form schemas, exercised the way a browser actually submits them.
 *
 * The case that matters here is the **unchecked checkbox**, which is simply absent from the
 * form data. The GP-07 acceptance run found that every such save was being refused after
 * the zod 3 → 4 migration, because a union containing `z.undefined()` no longer satisfies a
 * missing object key. Hiding an FAQ, deactivating a service and unpublishing a testimonial
 * were all affected — each failed with a validation error naming a field the owner had not
 * touched. These tests pin the behaviour in both directions.
 */

const body = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return formToObject(form);
};

describe('an unchecked checkbox is a missing key, not an error', () => {
  it('saves an FAQ with the visibility toggle off', () => {
    const parsed = faqSchema.safeParse(
      body({ question_bn: 'প্রশ্ন', question_en: 'A question for the list', answer_bn: 'উত্তর', answer_en: 'An answer.', sort_order: '9001' }),
    );
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    if (parsed.success) expect(parsed.data.is_active).toBe(false);
  });

  it('saves a service with the visibility toggle off', () => {
    const parsed = serviceSchema.safeParse(body({ title: 'A service', summary_en: 'What it covers.', sort_order: '5' }));
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    if (parsed.success) expect(parsed.data.is_active).toBe(false);
  });

  it('saves a testimonial with the visibility toggle off', () => {
    const parsed = testimonialSchema.safeParse(
      body({ name: 'An author', role_en: 'Researcher', content_en: 'A quote worth showing.', rating: '5', sort_order: '0' }),
    );
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    if (parsed.success) expect(parsed.data.is_active).toBe(false);
  });
});

describe('a checked checkbox still reads as true', () => {
  it('accepts the browser value "on"', () => {
    const parsed = faqSchema.safeParse(
      body({ question_bn: 'প্রশ্ন', question_en: 'A question for the list', answer_bn: 'উত্তর', answer_en: 'An answer.', sort_order: '1', is_active: 'on' }),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.is_active).toBe(true);
  });

  it('treats an empty value as off rather than on', () => {
    const parsed = faqSchema.safeParse(
      body({ question_bn: 'প্রশ্ন', question_en: 'A question for the list', answer_bn: 'উত্তর', answer_en: 'An answer.', sort_order: '1', is_active: '' }),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.is_active).toBe(false);
  });
});

describe('validation still refuses what it refused before', () => {
  it('refuses an FAQ with no usable language pair', () => {
    const parsed = faqSchema.safeParse(body({ question_bn: '', question_en: 'Hi', answer_bn: '', answer_en: '', sort_order: '0' }));
    expect(parsed.success).toBe(false);
  });

  it('refuses a sort order outside the allowed range', () => {
    const parsed = faqSchema.safeParse(
      body({ question_bn: 'প্রশ্ন', question_en: 'A question for the list', answer_bn: 'উত্তর', answer_en: 'An answer.', sort_order: '10000' }),
    );
    expect(parsed.success).toBe(false);
  });
});
