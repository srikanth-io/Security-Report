import { z } from 'zod';

/**
 * Multipart upload shape handled by the controller. The file itself is
 * supplied via @UploadedFile() so it is not part of the Zod schema.
 */
export const UploadEvidence = z.object({
  caption: z.string().min(1).max(400),
  phase: z.enum(['before', 'after']),
  capturedAt: z.string().datetime({ offset: true }).optional(),
});
export type UploadEvidence = z.infer<typeof UploadEvidence>;

export const UpdateEvidence = z.object({
  caption: z.string().min(1).max(400).optional(),
  phase: z.enum(['before', 'after']).optional(),
  order: z.number().int().min(0).optional(),
});
export type UpdateEvidence = z.infer<typeof UpdateEvidence>;

/**
 * Upload safety — enforced by the controller before writing to disk.
 * CLAUDE.md §14 Security: "checked for type and size".
 */
export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
export const EVIDENCE_ALLOWED_MIME = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
]);
