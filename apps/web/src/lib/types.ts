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
