import { z } from 'zod';

// Finding and coverage import/export (v2). A findings bundle carries the text
// of each finding's latest snapshot; evidence files never travel (they hold
// client data and belong to their engagement).
export const FINDINGS_BUNDLE_FORMAT = 'security-report-findings';

const Step = z.object({ text: z.string().min(1).max(2000), command: z.string().max(4000).optional() });
const Remediation = z.object({
  priority: z.enum(['immediate', 'short-term', 'long-term', 'closure']),
  text: z.string().min(1).max(2000),
});

export const BundleFinding = z.object({
  code: z.string().max(20).optional(),
  title: z.string().trim().min(1).max(200),
  shortTitle: z.string().max(80).optional(),
  owaspTop10: z.string().max(64).optional(),
  owaspApi: z.string().max(64).optional(),
  cweIds: z.array(z.string().max(16)).max(10).default([]),
  affectedAsset: z.string().max(400).optional(),
  closureCriterion: z.string().max(400).optional(),
  cvssVector: z.string().max(120).optional(),
  description: z.array(z.string().max(8000)).max(40).default([]),
  impact: z.array(z.string().max(2000)).max(20).default([]),
  expectedResult: z.string().max(4000).optional(),
  actualResult: z.string().max(4000).optional(),
  steps: z.array(Step).max(50).default([]),
  remediation: z.array(Remediation).max(20).default([]),
});
export type BundleFinding = z.infer<typeof BundleFinding>;

export const ImportFindings = z.object({
  findings: z.array(BundleFinding).min(1).max(300),
  /** Skip a finding whose title already exists in the engagement. */
  skipExisting: z.boolean().default(true),
});
export type ImportFindings = z.infer<typeof ImportFindings>;

export const ImportTestCaseRow = z.object({
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(200),
  phase: z.string().trim().max(120).optional(),
  owaspRef: z.string().trim().max(64).optional(),
  result: z.enum(['pass', 'fail', 'not-tested', 'n/a']).optional(),
});
export const ImportTestCases = z.object({
  rows: z.array(ImportTestCaseRow).min(1).max(2000),
  /** skip: leave existing codes alone. update: overwrite their title, phase, OWASP and result. */
  mode: z.enum(['skip', 'update']).default('skip'),
});
export type ImportTestCases = z.infer<typeof ImportTestCases>;
