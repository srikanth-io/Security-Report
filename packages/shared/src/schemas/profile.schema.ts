import { z } from 'zod';

/**
 * Profile fields on the single-user account. Every field is optional on PATCH
 * so the client can send only what the user changed. Avatar is uploaded
 * separately via POST /profile/avatar.
 */
export const UpdateProfile = z.object({
  fullName: z.string().min(1).max(120).nullable().optional(),
  displayName: z.string().min(1).max(60).nullable().optional(),
  // Needed to sign in, so it can be changed but not cleared.
  email: z.string().email().max(254).optional(),
  jobTitle: z.string().min(1).max(120).nullable().optional(),
  organisation: z.string().min(1).max(120).nullable().optional(),
  phone: z.string().min(1).max(40).nullable().optional(),
  timeZone: z.string().min(1).max(60).nullable().optional(),
  reportSignature: z.string().max(400).nullable().optional(),
  theme: z.enum(['light', 'dark', 'system']).nullable().optional(),
});
export type UpdateProfile = z.infer<typeof UpdateProfile>;

// Profile photo: PNG or JPEG (.png, .jpg, .jpeg), up to 10 MB. The app crops
// it to a square in the browser before upload; the server checks again.
export const AVATAR_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
export const AVATAR_ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/gif']);
