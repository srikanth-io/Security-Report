import { z } from 'zod';
import { IsoDate } from './common.schema';

/**
 * Creating a round is always relative to its engagement:
 *   kind=initial  → the first draft round; label is auto "v1.0"
 *   kind=retest   → next retest round; label is auto "R<seq>"
 *   kind=correction → fixes a previous round's text only; label is "v1.1" etc.
 *
 * `testedAppVersion` is the build the tester hit against this round and is
 * displayed in the document-control version-history table.
 */
export const CreateRound = z.object({
  kind: z.enum(['initial', 'retest', 'correction']),
  testedAppVersion: z.string().max(64).optional(),
  reportDate: IsoDate.optional(),
  notes: z.string().max(2000).optional(),
});
export type CreateRound = z.infer<typeof CreateRound>;

export const UpdateRound = z.object({
  testedAppVersion: z.string().max(64).optional(),
  reportDate: IsoDate.optional(),
  notes: z.string().max(2000).optional(),
});
export type UpdateRound = z.infer<typeof UpdateRound>;

export const PutNarrative = z.object({
  executiveSummary: z.string().max(4000).default(''),
  riskRating: z.string().max(200).default(''),
  riskPostureText: z.string().max(4000).default(''),
  rootCauses: z.string().max(4000).default(''),
  businessConsequences: z.string().max(4000).default(''),
  strategicRecommendations: z.string().max(4000).default(''),
  conclusion: z.string().max(4000).default(''),
});
export type PutNarrative = z.infer<typeof PutNarrative>;

export const PutRoadmap = z.object({
  buckets: z.array(
    z.object({
      // P0-P2 are suggested from severity; the tester can add columns up to P9.
      priority: z.string().regex(/^P[0-9]$/),
      label: z.string().trim().max(60).nullish(),
      timeline: z.string().min(1).max(64),
      items: z
        .array(
          z.object({
            findingIds: z.array(z.string()).min(1),
            title: z.string().trim().max(120).nullish(),
            actionText: z.string().min(1).max(2000),
            order: z.number().int().min(0).default(0),
          }),
        )
        .default([]),
    }),
  ),
});
export type PutRoadmap = z.infer<typeof PutRoadmap>;
