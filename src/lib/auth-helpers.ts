export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const USERNAME_REGEX = /^[a-z0-9_]{3,32}$/;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      normalized: '',
      error: 'Username must be 3–32 characters using lowercase letters, numbers, or underscores.',
    };
  }
  const normalized = normalizeUsername(raw);
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username must be 3–32 characters using lowercase letters, numbers, or underscores.',
    };
  }
  return { valid: true, normalized };
}

export function validatePassword(
  raw: unknown,
  options?: { requireStrength?: boolean }
): { valid: boolean; error?: string } {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (options?.requireStrength && (!/[A-Za-z]/.test(raw) || !/\d/.test(raw))) {
    return {
      valid: false,
      error: 'Password must include at least one letter and one number.',
    };
  }
  return { valid: true };
}

export function usernameToInternalEmail(normalizedUsername: string): string {
  return `${normalizedUsername}@users.kinetic-gym.com`;
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, normalized: '', error: 'Enter a valid email address.' };
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return { valid: false, normalized, error: 'Enter a valid email address.' };
  }
  return { valid: true, normalized };
}

/**
 * Validates a post-auth redirect target (`next` query param) so it only allows
 * safe same-origin relative paths (starts with `/` and not `//` or `/\`),
 * preventing open-redirect vulnerabilities. Defaults to `/`.
 */
export function sanitizeNextPath(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

