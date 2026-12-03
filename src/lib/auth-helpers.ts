const USERNAME_REGEX = /^[a-z0-9_.-]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeUsername(raw);
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username must be 3–32 characters using letters, numbers, _, ., or -.',
    };
  }
  return { valid: true, normalized };
}

export function usernameToInternalEmail(normalizedUsername: string): string {
  return `${normalizedUsername}@users.kinetic-gym.com`;
}
