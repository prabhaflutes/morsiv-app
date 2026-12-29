/**
 * Strict @username normalization & validation:
 * - 3–20 characters
 * - lowercase letters (a–z), numbers (0–9), underscores (_), and dots (.)
 * - no leading dot, no trailing dot, no consecutive dots (..)
 */
export const USERNAME_ALLOWED_RE = /^[a-z0-9._]+$/;

export function sanitizeUsernameInput(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
}

export function validateUsername(raw: string): { valid: boolean; reason?: string } {
  const value = raw.trim().toLowerCase();
  if (value.length < 3) {
    return { valid: false, reason: 'Must be at least 3 characters.' };
  }
  if (value.length > 20) {
    return { valid: false, reason: 'Must be 20 characters or fewer.' };
  }
  if (!USERNAME_ALLOWED_RE.test(value)) {
    return { valid: false, reason: 'Use only lowercase letters, numbers, _ and .' };
  }
  if (value.startsWith('.') || value.endsWith('.')) {
    return { valid: false, reason: 'Cannot start or end with a dot.' };
  }
  if (value.includes('..')) {
    return { valid: false, reason: 'Cannot contain consecutive dots (..).' };
  }
  return { valid: true };
}

export function validateEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim());
}

export function computeAgeFromDob(dob?: string): number | null {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age < 13 || age > 120) return null;
  return age;
}

export function maskEmail(email?: string | null): string {
  if (!email) return 'Not available';
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] ?? '*'}*@${domain}`;
  return `${local[0]}${'•'.repeat(Math.min(5, Math.max(2, local.length - 2)))}${local[local.length - 1]}@${domain}`;
}
