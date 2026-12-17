import { z } from 'zod';

/**
 * Profile fields on the single-user account. Every field is optional on PATCH
 * so the client can send only what the user changed. Avatar is uploaded
 * separately via POST /profile/avatar.
 */
export const UpdateProfile = z.object({
  fullName: z.string().min(1).max(120).nullable().optional(),
  displayName: z.string().min(1).max(60).nullable().optional(),
  email: z.string().email().max(254).nullable().optional(),
  jobTitle: z.string().min(1).max(120).nullable().optional(),
  organisation: z.string().min(1).max(120).nullable().optional(),
  phone: z.string().min(1).max(40).nullable().optional(),
  timeZone: z.string().min(1).max(60).nullable().optional(),
  reportSignature: z.string().max(400).nullable().optional(),
});
export type UpdateProfile = z.infer<typeof UpdateProfile>;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
export const AVATAR_ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
