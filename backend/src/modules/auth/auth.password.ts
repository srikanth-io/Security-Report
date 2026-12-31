import { z } from 'zod';

// Password policy, shared by first-run, forgot-password reset and any future
// password change: at least 12 characters with three of upper, lower, digit,
// symbol. The frontend checks the same rule live (lib/auth-form.ts).
const PASSWORD_CLASSES = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/] as const;

export const PasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .refine((pw) => Buffer.byteLength(pw) <= 72, 'Password must be at most 72 characters') // Supabase Auth keeps no more (bcrypt)
  .refine(
    (pw) => PASSWORD_CLASSES.filter((re) => re.test(pw)).length >= 3,
    'Password must include three of: upper case, lower case, digit, symbol',
  );
