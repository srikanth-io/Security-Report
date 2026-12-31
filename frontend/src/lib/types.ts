import type { EngagementStage } from '@security-report/shared';
// Response shapes the web app reads from the API. These mirror what the
// Nest controllers return via the Prisma selects, named so the components
// don't need to know the underlying DB fields.

export type ClientContact = { name: string; role: string; email: string; phone: string };

/** A client is a company the organisation holds data for, with its profile and report branding. */
export type Client = {
  id: string;
  name: string;
  shortCode: string;
  contacts: ClientContact[];
  notes: string | null;
  hasLogo?: boolean;
  legalName?: string | null;
  address?: string | null;
  registrationNo?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  brandColor?: string | null;
  reportDisclaimer?: string | null;
  reportFooter?: string | null;
  updatedAt?: string;
  _count?: { engagements: number };
};

export type EngagementListItem = {
  id: string;
  title: string;
  targetName: string;
  environment: string;
  classification: string;
  client: { id: string; name: string; shortCode: string };
  _count: { rounds: number; findings: number };
  /** ISO dates of the assessment window (the list endpoint includes them). */
  windowStart?: string | null;
  windowEnd?: string | null;
  stage: EngagementStage;
};

export type Engagement = EngagementListItem & {
  clientReference: string | null;
  platformOperator: string | null;
  preparedBy: string;
  approach: string;
  frameworks: string[];
  nextFindingSeq: number;
  /** getEngagement returns the whole client row; logoBlobId says whether it has a logo. */
  client: { id: string; name: string; shortCode: string; logoBlobId?: string | null; updatedAt?: string };
};

export type NewEngagementInput = {
  clientId: string;
  title: string;
  clientReference?: string;
  platformOperator?: string;
  preparedBy: string;
  targetName: string;
  environment: string;
  approach: string;
  frameworks: string[];
  classification: string;
  windowStart?: string;
  windowEnd?: string;
};

// Values match the Zod enums on the server side (packages/shared).
export const ENVIRONMENTS = ['production', 'staging', 'uat', 'dev', 'other'] as const;
export const APPROACHES = ['black-box', 'grey-box', 'white-box'] as const;
export const CLASSIFICATIONS = ['Public', 'Internal', 'Confidential', 'Restricted'] as const;
export type Round = {
  id: string;
  seq: number;
  label: string;
  kind: 'initial' | 'retest' | 'correction';
  status: 'draft' | 'issued';
  testedAppVersion: string | null;
  reportDate: string | null;
  issuedAt: string | null;
  notes: string | null;
  pdfPath: string | null;
  pdfSha256: string | null;
};

export type FindingListItem = {
  id: string;
  code: string;
  title: string;
  shortTitle: string | null;
  owaspTop10: string | null;
  affectedAsset?: string | null;
  /** Set on a sub-finding (F-031-A). */
  parentId?: string | null;
  snapshot?: {
    status: string;
    severity: string;
    cvssScore: number;
    cvssVector: string;
  } | null;
};

export type Step = { order: number; text: string; command?: string | null };
export type RemediationItem = { order: number; priority: 'immediate' | 'short-term' | 'long-term'; text: string };
export type EvidenceRow = {
  id: string;
  order: number;
  filePath: string;
  caption: string;
  phase: 'before' | 'after';
  sha256: string;
  capturedAt: string;
  mime: string | null;
  redactedAt?: string | null;
};

export type Snapshot = {
  findingId: string;
  roundId: string;
  status: string;
  severity: string;
  cvssVector: string;
  cvssScore: number;
  description: string[];
  impact: string[];
  evidenceIntro: string | null;
  expectedResult: string | null;
  actualResult: string | null;
  roundNote: string | null;
  steps: Step[];
  remediation: RemediationItem[];
  evidence: EvidenceRow[];
  finding: {
    id: string;
    code: string;
    title: string;
    shortTitle: string | null;
    owaspTop10: string | null;
    affectedAsset?: string | null;
  };
  round: {
    id: string;
    label: string;
    status: 'draft' | 'issued';
  };
};

export const FINDING_STATUSES = [
  'Potential',
  'Confirmed',
  'Not Confirmed',
  'Retest Required',
  'Retest Failed',
  'Closed',
  'False Positive',
  'Informational',
] as const;

export const REMEDIATION_PRIORITIES = ['immediate', 'short-term', 'long-term'] as const;

export { OWASP_TOP_10_2025, owaspTop10Label } from '@security-report/shared';

export const FRAMEWORK_OPTIONS = [
  'OWASP Top 10:2025',
  'OWASP API Top 10',
  'OWASP ASVS 5.0',
  'OWASP MASVS',
  'PTES',
  'NIST CSF 2.0',
  'CIS v8.1',
  'MITRE ATT&CK',
];
