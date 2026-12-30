import { z } from 'zod';
import { Cuid, IsoDate, patchOf } from './common.schema';

/** The set of frameworks we track on an engagement. Free-form string list. */
const FrameworkList = z.array(z.string().min(1).max(64)).max(16);

export const CreateEngagement = z.object({
  clientId: Cuid,
  title: z.string().min(1).max(200),
  clientReference: z.string().max(200).optional().default(''),
  platformOperator: z.string().max(200).optional(),
  preparedBy: z.string().min(1).max(200),
  targetName: z.string().min(1).max(200),
  environment: z.string().min(1).max(64),
  approach: z.string().min(1).max(400),
  frameworks: FrameworkList.default([]),
  classification: z.string().max(64).default('Confidential'),
  /** Needed before the report is issued, not to start: the dates often arrive later. */
  windowStart: IsoDate.optional(),
  windowEnd: IsoDate.optional(),
});
export type CreateEngagement = z.infer<typeof CreateEngagement>;

export const UpdateEngagement = patchOf(CreateEngagement).omit({ clientId: true });
export type UpdateEngagement = z.infer<typeof UpdateEngagement>;

// ---- Scope + methodology detail schemas

export const CreateScopeAsset = z.object({
  name: z.string().min(1).max(200),
  url: z.string().url().max(400).optional(),
  stackNotes: z.string().max(400).optional(),
});
export type CreateScopeAsset = z.infer<typeof CreateScopeAsset>;
export const UpdateScopeAsset = patchOf(CreateScopeAsset);
export type UpdateScopeAsset = z.infer<typeof UpdateScopeAsset>;

export const CreateScopeNote = z.object({
  kind: z.enum(['exclusion', 'constraint']),
  text: z.string().min(1).max(400),
});
export type CreateScopeNote = z.infer<typeof CreateScopeNote>;
export const UpdateScopeNote = patchOf(CreateScopeNote);
export type UpdateScopeNote = z.infer<typeof UpdateScopeNote>;

export const CreateTool = z.object({
  name: z.string().min(1).max(200),
  use: z.string().min(1).max(400),
});
export type CreateTool = z.infer<typeof CreateTool>;
export const UpdateTool = patchOf(CreateTool);
export type UpdateTool = z.infer<typeof UpdateTool>;

export const CreatePhase = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(400).optional(),
  status: z.enum(['pending', 'in-progress', 'done', 'skipped']).default('pending'),
});
export type CreatePhase = z.infer<typeof CreatePhase>;
export const UpdatePhase = patchOf(CreatePhase);
export type UpdatePhase = z.infer<typeof UpdatePhase>;

export const CreateTestCase = z.object({
  code: z.string().min(1).max(40),
  title: z.string().min(1).max(200),
  phaseId: Cuid.optional(),
  owaspRef: z.string().max(64).optional(),
  result: z.enum(['pass', 'fail', 'not-tested', 'n/a']).default('not-tested'),
  findingId: Cuid.optional(),
});
export type CreateTestCase = z.infer<typeof CreateTestCase>;
export const UpdateTestCase = patchOf(CreateTestCase);
export type UpdateTestCase = z.infer<typeof UpdateTestCase>;

export const CreateTestAccount = z.object({
  role: z.string().min(1).max(64),
  tenant: z.string().max(200).optional(),
  maskedIdentifier: z.string().min(1).max(200),
  notes: z.string().max(400).optional(),
});
export type CreateTestAccount = z.infer<typeof CreateTestAccount>;
export const UpdateTestAccount = patchOf(CreateTestAccount);
export type UpdateTestAccount = z.infer<typeof UpdateTestAccount>;

export const CreateIncident = z.object({
  date: IsoDate,
  description: z.string().min(1).max(1000),
  cleanupStatus: z.string().min(1).max(200),
});
export type CreateIncident = z.infer<typeof CreateIncident>;
export const UpdateIncident = patchOf(CreateIncident);
export type UpdateIncident = z.infer<typeof UpdateIncident>;
