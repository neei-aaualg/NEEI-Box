export const UALG_EMAIL_REGEX = /^a\d{1,8}@ualg\.pt$/;
const GENERIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const OTP_LENGTH = 6;
export const OTP_REGEX = new RegExp(`^\\d{${OTP_LENGTH}}$`);

export const LIMITS = {
  emailLength: 254,
  courseName: 120,
  materialTitle: 160,
  tagName: 40,
  tagsPerMaterial: 10,
  fileName: 200,
  maxYear: 6,
} as const;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > LIMITS.emailLength) return null;
  return email;
}

export function isEmail(value: string): boolean {
  return GENERIC_EMAIL_REGEX.test(value);
}

export function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .toLowerCase()
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

export function canRequestLogin(email: string): boolean {
  return UALG_EMAIL_REGEX.test(email) || getAdminEmails().includes(email);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

// Trims a free-text field and enforces a length cap. Returns null when the
// value is missing (and required), not a string, or too long.
export function cleanText(
  value: unknown,
  maxLength: number,
  { required = true }: { required?: boolean } = {}
): string | null {
  if (value === undefined || value === null || value === '') {
    return required ? null : '';
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (required && !text) return null;
  if (text.length > maxLength) return null;
  return text;
}

export function isValidYear(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= LIMITS.maxYear
  );
}

export function isValidSemester(value: unknown): value is number {
  return value === 1 || value === 2;
}
