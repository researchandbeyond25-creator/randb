import { describe, expect, it } from 'vitest';
import { formatPrice, fromBanglaDigits, makeRefCode, parseStat, toBanglaDigits } from '@/lib/format';
import { homePath, isLang, pick, pickList } from '@/lib/i18n';
import { hashPassword, verifyPassword } from '@/lib/password';

describe('deterministic utilities', () => {
  it('localizes digits and formats references', () => {
    expect(toBanglaDigits('120')).toBe('১২০');
    expect(fromBanglaDigits('১২০')).toBe('120');
    expect(formatPrice(150000, 'en')).toBe('৳1,50,000');
    expect(makeRefCode(7, new Date('2026-11-01T00:00:00Z'))).toBe('RB-2611-0007');
    expect(parseStat('১৫০+')).toEqual({ prefix: '', number: 150, suffix: '+' });
  });
  it('handles locale selection and fallbacks', () => {
    expect(isLang('bn')).toBe(true); expect(isLang('xx')).toBe(false);
    expect(homePath('en')).toBe('/en'); expect(homePath('bn')).toBe('/');
    expect(pick('bn', '', 'fallback')).toBe('fallback');
    expect(pickList('en', ['বি'], [])).toEqual(['বি']);
  });
  it('hashes and rejects incorrect passwords', () => {
    const hash = hashPassword('synthetic-password');
    expect(verifyPassword('synthetic-password', hash)).toBe(true);
    expect(verifyPassword('wrong', hash)).toBe(false);
    expect(verifyPassword('x', 'malformed')).toBe(false);
  });
});
