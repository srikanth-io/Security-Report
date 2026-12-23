import { z } from 'zod';
import { patchOf } from './common.schema';

/**
 * Library finding: a reusable template for a vulnerability pattern the tester
 * sees across engagements (e.g. "No server-side password policy"). Lives at the
 * installation level, not the engagement level. Instantiated with
 * POST /engagements/:id/findings/from-library/:libraryId.
 *
 * The library stores paragraph-style description and impact as string arrays
 * (same encoding as FindingSnapshot) and remediation as an array of items.
 * The CVSS vector is optional — some patterns ("missing security header") map
 * onto several concrete vectors depending on the deployed context.
 */
export const RemediationItemSchema = z.object({
  priority: z.enum(['immediate', 'short-term', 'long-term', 'closure']),
  text: z.string().min(1),
});
export type RemediationItemInput = z.infer<typeof RemediationItemSchema>;

export const CreateLibraryFinding = z.object({
  title: z.string().min(2).max(240),
  description: z.array(z.string()).min(1),
  impact: z.array(z.string()).min(1),
  remediation: z.array(RemediationItemSchema).min(1),
  owaspTop10: z.string().optional(),
  owaspApi: z.string().optional(),
  cweIds: z.array(z.string()).optional(),
  defaultVector: z.string().optional(),
});
export type CreateLibraryFinding = z.infer<typeof CreateLibraryFinding>;

export const UpdateLibraryFinding = patchOf(CreateLibraryFinding);
export type UpdateLibraryFinding = z.infer<typeof UpdateLibraryFinding>;

export const CreateGlossaryTerm = z.object({
  term: z.string().min(1).max(80),
  definition: z.string().min(1).max(2000),
});
export type CreateGlossaryTerm = z.infer<typeof CreateGlossaryTerm>;
export const UpdateGlossaryTerm = patchOf(CreateGlossaryTerm);
export type UpdateGlossaryTerm = z.infer<typeof UpdateGlossaryTerm>;

export const CreateReference = z.object({
  label: z.string().min(1).max(160),
  url: z.string().url().max(2000),
});
export type CreateReference = z.infer<typeof CreateReference>;
export const UpdateReference = patchOf(CreateReference);
export type UpdateReference = z.infer<typeof UpdateReference>;
