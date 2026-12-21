// Response shapes the web app reads from the API. These mirror what the
// Nest controllers return via the Prisma selects, named so the components
// don't need to know the underlying DB fields.

export type Client = {
  id: string;
  name: string;
  shortCode: string;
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
  windowStart?: string;
  windowEnd?: string;
};

export type Engagement = EngagementListItem & {
  clientReference: string | null;
  platformOperator: string;
  preparedBy: string;
  approach: string;
  frameworks: string[];
  windowStart: string;
  windowEnd: string;
  nextFindingSeq: number;
};

export type NewEngagementInput = {
  clientId: string;
  title: string;
  clientReference?: string;
  platformOperator: string;
  preparedBy: string;
  targetName: string;
  environment: string;
  approach: string;
  frameworks: string[];
  classification: string;
  windowStart: string;
  windowEnd: string;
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

export const OWASP_TOP_10_2025 = [
  'A01:2025 Broken Access Control',
  'A02:2025 Cryptographic Failures',
  'A03:2025 Injection',
  'A04:2025 Insecure Design',
  'A05:2025 Security Misconfiguration',
  'A06:2025 Vulnerable and Outdated Components',
  'A07:2025 Identification and Authentication Failures',
  'A08:2025 Software and Data Integrity Failures',
  'A09:2025 Security Logging and Monitoring Failures',
  'A10:2025 Server-Side Request Forgery',
];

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
