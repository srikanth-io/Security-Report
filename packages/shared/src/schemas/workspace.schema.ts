import { z } from 'zod';
import { Cuid, IsoDate, patchOf } from './common.schema';

/** Where an engagement is in its life, in order. The tester moves it; issuing a round and starting a retest move it too. */
export const ENGAGEMENT_STAGES = ['intake', 'understand', 'plan', 'approved', 'testing', 'review', 'issued', 'retest', 'closed'] as const;
export type EngagementStage = (typeof ENGAGEMENT_STAGES)[number];
export const SetEngagementStage = z.object({ stage: z.enum(ENGAGEMENT_STAGES) });
export type SetEngagementStage = z.infer<typeof SetEngagementStage>;

export const INTAKE_STATUSES = ['waiting', 'received', 'not-needed'] as const;
export type IntakeStatus = (typeof INTAKE_STATUSES)[number];
export const CreateIntakeItem = z.object({
  label: z.string().trim().min(1).max(200),
  status: z.enum(INTAKE_STATUSES).default('waiting'),
  note: z.string().max(1000).optional(),
});
export type CreateIntakeItem = z.infer<typeof CreateIntakeItem>;
export const UpdateIntakeItem = patchOf(CreateIntakeItem);
export type UpdateIntakeItem = z.infer<typeof UpdateIntakeItem>;

/** Written permission to test. Optional: the app warns without one, it never blocks. */
const AuthorizationFields = z.object({
  approvedBy: z.string().trim().min(1).max(200),
  approverRole: z.string().max(200).optional(),
  approvedOn: IsoDate,
  scope: z.string().trim().min(1).max(2000),
  validFrom: IsoDate.nullish(),
  validUntil: IsoDate.nullish(),
  /** The approval mail or letter, one of the engagement's documents. */
  documentId: Cuid.nullish(),
});
export const CreateAuthorization = AuthorizationFields.refine((a) => !a.validFrom || !a.validUntil || a.validFrom <= a.validUntil, {
  path: ['validUntil'],
  message: 'must not be before validFrom',
});
export type CreateAuthorization = z.infer<typeof CreateAuthorization>;
export const UpdateAuthorization = patchOf(AuthorizationFields);
export type UpdateAuthorization = z.infer<typeof UpdateAuthorization>;

export const CreateEngagementContact = z.object({
  name: z.string().trim().min(1).max(200),
  role: z.string().max(200).optional(),
  email: z.string().max(200).optional(),
  phone: z.string().max(60).optional(),
  /** Who to call when a test breaks something. */
  emergency: z.boolean().default(false),
});
export type CreateEngagementContact = z.infer<typeof CreateEngagementContact>;
export const UpdateEngagementContact = patchOf(CreateEngagementContact);
export type UpdateEngagementContact = z.infer<typeof UpdateEngagementContact>;

export const DOCUMENT_KINDS = ['authorization', 'product', 'api', 'plan', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const UploadDocument = z.object({ kind: z.enum(DOCUMENT_KINDS).default('other') });
export const DOCUMENT_MAX_BYTES = 15 * 1024 * 1024; // 15 MiB
/** Accepted extensions and the type each is stored and downloaded as. */
export const DOCUMENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  eml: 'message/rfc822',
  msg: 'application/vnd.ms-outlook',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  yaml: 'application/yaml',
  yml: 'application/yaml',
};

/** What a new engagement asks the project manager for. */
export const STANDARD_INTAKE = [
  'Written authorization to test',
  'Application links and environments',
  'App builds or installers',
  'Test accounts for every role',
  'API documents or collections',
  'Product walkthrough with the manager or developer',
  'Items that must not be tested',
  'Test window and rate limits',
  'Emergency contact',
] as const;

/** A new engagement's phases, each with the PTES section it belongs to. */
export const STANDARD_PHASES = [
  ['Pre-Engagement', 'PTES: Pre-engagement Interactions'],
  ['Reconnaissance', 'PTES: Intelligence Gathering'],
  ['Discovery & Mapping', 'PTES: Threat Modeling'],
  ['Authentication', 'PTES: Vulnerability Analysis'],
  ['Session Management', 'PTES: Vulnerability Analysis'],
  ['Authorization', 'PTES: Vulnerability Analysis and Exploitation'],
  ['Injection', 'PTES: Vulnerability Analysis and Exploitation'],
  ['Client-Side Security', 'PTES: Vulnerability Analysis and Exploitation'],
  ['API Security', 'PTES: Vulnerability Analysis and Exploitation'],
  ['Business Logic', 'PTES: Exploitation and Post Exploitation'],
  ['Configuration & Data', 'PTES: Vulnerability Analysis'],
  ['Validation & Reporting', 'PTES: Reporting'],
] as const;
