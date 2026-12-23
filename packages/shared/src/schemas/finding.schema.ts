import { z } from 'zod';
import { isValidVector } from '../cvss';
import { Cuid, patchOf } from './common.schema';

/**
 * A finding exists per engagement. Its identity (code, title) never changes
 * after create; per-round state lives on FindingSnapshot.
 */
export const CreateFinding = z.object({
  title: z.string().min(1).max(200),
  shortTitle: z.string().max(80).optional(),
  parentId: Cuid.optional(),
  owaspTop10: z.string().max(64).optional(),
  owaspApi: z.string().max(64).optional(),
  cweIds: z.array(z.string().max(16)).max(10).default([]),
  affectedAsset: z.string().max(400).optional(),
  closureCriterion: z.string().max(400).optional(),
});
export type CreateFinding = z.infer<typeof CreateFinding>;

export const UpdateFinding = patchOf(CreateFinding);
export type UpdateFinding = z.infer<typeof UpdateFinding>;

/** The whole set of findings related to this one; the link reads the same from both sides. */
export const SetRelatedFindings = z.object({ findingIds: z.array(Cuid).max(20) });
export type SetRelatedFindings = z.infer<typeof SetRelatedFindings>;

const StatusEnum = z.enum([
  'Potential',
  'Confirmed',
  'Not Confirmed',
  'Retest Required',
  'Retest Failed',
  'Closed',
  'False Positive',
  'Informational',
]);

const StepInput = z.object({
  order: z.number().int().min(0),
  text: z.string().min(1).max(2000),
  command: z.string().max(4000).optional(),
});

const RemediationInput = z.object({
  order: z.number().int().min(0),
  priority: z.enum(['immediate', 'short-term', 'long-term', 'closure']),
  text: z.string().min(1).max(2000),
});

/**
 * A snapshot is the finding's state in one round. PUT writes the snapshot,
 * its steps, and its remediation items atomically. Evidence is uploaded
 * separately via POST /snapshots/:id/evidence.
 */
export const PutFindingSnapshot = z.object({
  status: StatusEnum,
  // CVSS 3.1 or 4.0: each finding picks its version through the vector.
  cvssVector: z.string().max(400).refine(isValidVector, 'invalid CVSS vector'),
  description: z.array(z.string().min(1).max(4000)).min(1),
  impact: z.array(z.string().min(1).max(2000)).default([]),
  expectedResult: z.string().max(2000).optional(),
  actualResult: z.string().max(2000).optional(),
  evidenceIntro: z.string().max(2000).optional(),
  roundNote: z.string().max(2000).optional(),
  steps: z.array(StepInput).default([]),
  remediation: z.array(RemediationInput).default([]),
});
export type PutFindingSnapshot = z.infer<typeof PutFindingSnapshot>;
