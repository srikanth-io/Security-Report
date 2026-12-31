// Shared rules for the authentication forms (sign-in, first-run sign-up,
// two-factor and recovery steps). Every rule is a pure function of the
// current value so the forms can validate on each keystroke. Messages come
// from @security-report/content; nothing here renders text.
import { ui } from '@security-report/content';

const v = ui.common.auth.validation;

export const USERNAME_MIN = 3;
/** A username is lowercase letters, dots and hyphens only (user decision 2026-12-23). */
export const USERNAME_RE = /^[a-z.-]+$/;

/** What may be typed in a username field: capitals become lowercase, anything else is dropped. */
export const cleanUsername = (raw: string): string => raw.toLowerCase().replace(/[^a-z.-]/g, '');
export const PASSWORD_MIN = 12;
/** In bytes, as the server counts: Supabase Auth keeps no more. */
export const PASSWORD_MAX = 72;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Text inputs are trimmed when the field loses focus and again on submit,
 * never on each keystroke (trimming while typing would drop the space in
 * "Mary Ann"). Passwords are never trimmed: a leading or trailing space is
 * part of the secret the user chose.
 */
export const trim = (value: string): string => value.trim();

export function usernameError(raw: string): string | undefined {
  const value = trim(raw);
  if (!value) return v.usernameRequired;
  if (value.length < USERNAME_MIN) return v.usernameShort;
  if (!USERNAME_RE.test(value)) return v.usernameChars;
  return undefined;
}

export function emailError(raw: string): string | undefined {
  const value = trim(raw);
  if (!value) return v.emailRequired;
  if (!EMAIL_RE.test(value)) return v.emailInvalid;
  return undefined;
}

export function requiredError(raw: string, message: string): string | undefined {
  return trim(raw) ? undefined : message;
}

/** Number of character classes present: upper, lower, digit, symbol (0–4). */
export function passwordClassCount(pw: string): number {
  return [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
}

/** Live checklist for a new password. Each rule is true or false right now. */
export function passwordChecks(pw: string) {
  return {
    length: pw.length >= PASSWORD_MIN && new TextEncoder().encode(pw).length <= PASSWORD_MAX,
    classes: passwordClassCount(pw) >= 3,
  };
}

export function newPasswordValid(pw: string): boolean {
  const c = passwordChecks(pw);
  return c.length && c.classes;
}

/** Six digits, nothing else. */
export function codeError(raw: string): string | undefined {
  return /^\d{6}$/.test(raw) ? undefined : v.codeInvalid;
}

export const validationText = v;
