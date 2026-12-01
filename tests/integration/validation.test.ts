import { describe, expect, it } from 'vitest';
import { makeInquirySchema } from '@/lib/validation';

const valid = { name: 'Synthetic User', email: 'TEST@example.com', phone: '+880 1700 000000', contact_method: 'email', service: 'other', budget_range: 'under_5k', deadline: '', description: 'A synthetic project description long enough for validation.' };
describe('inquiry validation integration boundary', () => {
  it('normalizes valid input without persistence', () => {
    const result = makeInquirySchema('en').parse(valid);
    expect(result.email).toBe('test@example.com'); expect(result.deadline).toBeNull();
  });
  it('rejects invalid service IDs and impossible dates', () => {
    const schema = makeInquirySchema('en');
    expect(schema.safeParse({ ...valid, service: '2147483648' }).success).toBe(false);
    expect(schema.safeParse({ ...valid, deadline: '2026-02-30' }).success).toBe(false);
    expect(schema.safeParse({ ...valid, service: '42', deadline: '2028-02-29' }).success).toBe(true);
  });
  it('rejects invalid input before persistence', () => {
    const result = makeInquirySchema('en').safeParse({ ...valid, email: 'bad', description: 'short' });
    expect(result.success).toBe(false);
  });
});
