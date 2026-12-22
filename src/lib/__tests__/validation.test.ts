import { describe, it, expect, afterEach } from 'vitest';
import {
  LIMITS,
  OTP_LENGTH,
  OTP_REGEX,
  canRequestLogin,
  cleanText,
  getAdminEmails,
  isEmail,
  isUuid,
  isValidSemester,
  isValidYear,
  normalizeEmail,
} from '@/lib/validation';

afterEach(() => {
  delete process.env.ADMIN_EMAILS;
});

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  A123@UALG.PT ')).toBe('a123@ualg.pt');
  });

  it.each([undefined, null, 42, '', '   ', `${'a'.repeat(250)}@x.pt`])(
    'rejects %s',
    (value) => {
      expect(normalizeEmail(value)).toBeNull();
    }
  );
});

describe('isEmail', () => {
  it('accepts plausible addresses and rejects the rest', () => {
    expect(isEmail('x@y.pt')).toBe(true);
    expect(isEmail('nope')).toBe(false);
  });
});

describe('admin emails and login eligibility', () => {
  it('parses ADMIN_EMAILS into a clean list', () => {
    process.env.ADMIN_EMAILS = ' Admin@Neei.online , ,b@c.pt';
    expect(getAdminEmails()).toEqual(['admin@neei.online', 'b@c.pt']);
  });

  it('returns an empty list when ADMIN_EMAILS is unset', () => {
    expect(getAdminEmails()).toEqual([]);
  });

  it('allows UAlg student addresses and listed admins only', () => {
    process.env.ADMIN_EMAILS = 'admin@neei.online';
    expect(canRequestLogin('a12345@ualg.pt')).toBe(true);
    expect(canRequestLogin('admin@neei.online')).toBe(true);
    expect(canRequestLogin('someone@gmail.com')).toBe(false);
    expect(canRequestLogin('a123456789@ualg.pt')).toBe(false);
  });
});

describe('OTP_REGEX', () => {
  it('matches exactly six digits', () => {
    expect(OTP_REGEX.test('123456')).toBe(true);
    expect(OTP_REGEX.test('12345')).toBe(false);
    expect(OTP_REGEX.test('1234567')).toBe(false);
    expect(OTP_REGEX.test('12a456')).toBe(false);
    expect(OTP_REGEX.test(' 123456')).toBe(false);
    expect(OTP_LENGTH).toBe(6);
  });
});

describe('isUuid', () => {
  it('accepts UUIDs only', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('../etc/passwd')).toBe(false);
    expect(isUuid(7)).toBe(false);
  });
});

describe('cleanText', () => {
  it('trims valid strings', () => {
    expect(cleanText('  olá ', 10)).toBe('olá');
  });

  it('rejects missing, blank, non-string and oversized required values', () => {
    expect(cleanText(undefined, 10)).toBeNull();
    expect(cleanText(null, 10)).toBeNull();
    expect(cleanText('', 10)).toBeNull();
    expect(cleanText('   ', 10)).toBeNull();
    expect(cleanText(5, 10)).toBeNull();
    expect(cleanText('x'.repeat(11), 10)).toBeNull();
  });

  it('turns missing optional values into an empty string', () => {
    expect(cleanText(undefined, 10, { required: false })).toBe('');
    expect(cleanText('   ', 10, { required: false })).toBe('');
    expect(cleanText('x'.repeat(11), 10, { required: false })).toBeNull();
  });
});

describe('year and semester', () => {
  it('validates the year range', () => {
    expect(isValidYear(1)).toBe(true);
    expect(isValidYear(LIMITS.maxYear)).toBe(true);
    expect(isValidYear(0)).toBe(false);
    expect(isValidYear(LIMITS.maxYear + 1)).toBe(false);
    expect(isValidYear(1.5)).toBe(false);
    expect(isValidYear('1')).toBe(false);
  });

  it('accepts only semester 1 or 2', () => {
    expect(isValidSemester(1)).toBe(true);
    expect(isValidSemester(2)).toBe(true);
    expect(isValidSemester(3)).toBe(false);
    expect(isValidSemester('1')).toBe(false);
  });
});
