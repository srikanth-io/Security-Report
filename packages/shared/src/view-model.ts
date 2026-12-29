import type {
  EvidencePhase,
  RemediationPriority,
  RoundKind,
  Severity,
  Status,
} from './enums';

/**
 * The typed input to the report renderer.
 * Nothing in here is stored — the API builds this from Engagement + Round + Snapshots
 * at render time (see "Never stored, always derived" in CLAUDE.md §8).
 */
export interface ReportViewModel {
  engagement: EngagementVM;
  round: RoundVM;
  classification: string; // single value shared by body and footer
  versionHistory: RoundHistoryRow[];
  /** Correction rounds only: what changed against the corrected round (derived). */
  correctionChanges?: CorrectionChangesVM;
  severityTotals: SeverityTotals;
  findings: FindingVM[]; // already ordered: severity, then CVSS desc, sub-findings after parent
  narrative: NarrativeVM;
  scope: ScopeVM;
  methodology: MethodologyVM;
  roadmap: RoadmapVM;
  testAccounts: TestAccountVM[];
  incidents: IncidentVM[];
  glossary: GlossaryEntryVM[];
  references: ReferenceVM[];
  owaspCoverage: OwaspCoverageRow[];
  /** OWASP API category codes (API1…) the coverage checklist lists but nobody ran. */
  owaspApiNotTested?: string[];
  /**
   * The company's own wording from Settings; a missing key prints the built-in
   * text. A client's own disclaimer replaces the Settings one, and its footer
   * line prints at the foot of every page.
   */
  reportText?: { distribution?: string; retention?: string; disclaimer?: string; closure?: string; footer?: string };
  /** Logos as data: URLs (the renderer has no file or network access). */
  branding?: {
    /**
     * Who issues the report. Absent: SwiftAnt with its built-in logo. null: no
     * company (no issuer name or logo anywhere in the report). logo: a data:
     * URL, 'builtin' for the issuer's own logo, or absent to print its name.
     */
    issuer?: { name: string; logo?: string } | null;
    /** The client's logo, shown as "Prepared for" on the covers. */
    clientLogo?: string;
    /** The client's accent colour (#rrggbb) for the cover accents. */
    accent?: string;
  };
  evidenceRegister: EvidenceRegisterRow[];
  appendixD: AppendixDVM;
}

export interface EngagementVM {
  clientName: string;
  /** The client's company profile, where filled in. */
  clientLegalName?: string;
  clientAddress?: string;
  clientWebsite?: string;
  clientReference: string;
  title: string;
  targetName: string;
  environment: string;
  approach: string;
  frameworks: string[];
  preparedBy: string;
  platformOperator?: string;
  windowStart: string; // ISO date
  windowEnd: string;
  testCasesExecuted: number;
  phaseCount: number;
}

export interface RoundVM {
  label: string; // v1.0, R1, R2, v1.1
  kind: RoundKind;
  seq: number;
  reportDate: string; // ISO date
  testedAppVersion: string;
  note?: string;
  pageCount?: number; // filled by renderer during the first pass
}

export interface CorrectionChangesVM {
  sourceLabel: string;
  /** Field keys, labelled by the report (labels.report.correctionFields). */
  findings: Array<{ code: string; title: string; fields: string[]; note?: string }>;
  narrative: string[];
  roadmapChanged: boolean;
}

export interface RoundHistoryRow {
  label: string;
  date: string;
  build: string;
  summary: string;
  isCurrent?: boolean;
}

export interface SeverityTotals {
  Critical: number;
  High: number;
  Medium: number;
  Low: number;
  Informational: number;
  closedSinceInitial?: number;
}

export interface FindingVM {
  code: string; // F-017
  title: string;
  shortTitle?: string;
  severity: Severity;
  cvssScore: number;
  cvssVector: string;
  status: Status;
  owaspTop10?: string;
  owaspApi?: string;
  cweIds?: string[];
  affectedAsset?: string;
  /** Codes of related findings that are in this round. */
  relatedCodes?: string[];
  firstSeenRoundLabel: string;
  lastTestedRoundLabel: string;
  description: string[]; // paragraphs
  evidenceIntro?: string;
  closureCriterion?: string;
  businessImpact?: string[]; // bullet points; omit entire block when empty
  statusHistory?: StatusHistoryNode[]; // omit when only one round
  steps: StepVM[];
  expectedResult?: string;
  actualResult?: string;
  evidence: EvidenceVM[];
  remediation: RemediationVM[];
  roundNote?: string;
}

export interface StatusHistoryNode {
  roundLabel: string;
  date: string;
  status: Status;
  reason?: string;
  isCurrent?: boolean;
}

export interface StepVM {
  n: number;
  text: string;
  command?: string; // if empty, step prints as text only
}

export interface EvidenceVM {
  caption: string;
  phase: EvidencePhase;
  roundLabel: string;
  src?: string; // data: URL of the image, read from blob storage
  text?: string; // the content instead, when the evidence is a text file
  figureNumber?: number; // filled at render time
}

export interface RemediationVM {
  priority: RemediationPriority | 'closure';
  text: string;
}

export interface NarrativeVM {
  executiveSummary: string;
  riskPostureText: string;
  riskRating?: string;
  rootCauses?: string;
  businessConsequences?: string;
  strategicRecommendations?: string;
  conclusion: string;
}

export interface ScopeVM {
  assets: { name: string; url?: string; stackNotes?: string }[];
  exclusions: string[];
  constraints: string[];
}

export interface MethodologyVM {
  phases: { name: string; status: string; description?: string }[];
  tools: { name: string; use: string }[];
}

export interface TestAccountVM {
  role: string;
  tenant?: string;
  maskedIdentifier: string;
  notes?: string;
}

export interface IncidentVM {
  date: string;
  description: string;
  cleanupStatus: string;
}

export interface GlossaryEntryVM {
  term: string;
  definition: string;
}

export interface ReferenceVM {
  label: string;
  url: string;
}

export interface OwaspCoverageRow {
  code: string; // A01:2025 Broken Access Control
  state: 'tested-with-findings' | 'tested-no-findings' | 'not-tested';
  findingCount: number;
}

export interface EvidenceRegisterRow {
  figureNumber: number;
  findingCode: string;
  caption: string;
  phase: EvidencePhase;
  roundLabel: string;
}

export interface RoadmapVM {
  P0: RoadmapBucketVM;
  P1: RoadmapBucketVM;
  P2: RoadmapBucketVM;
  /** Columns the tester added (P3..P9), in priority order. */
  extra?: Array<RoadmapBucketVM & { priority: string; label: string }>;
}
export interface RoadmapBucketVM {
  timeline: string;
  label?: string; // the tester's own column name, when set
  items: { findingCode: string; findingCodes?: string[]; actionText: string }[];
}

export interface AppendixDVM {
  rounds: AppendixDRound[];
  statusByRound: AppendixDRow[];
  roundNote?: { roundLabel: string; text: string };
}

export interface AppendixDRound {
  label: string;
  isCurrent?: boolean;
  testedBuild: string;
  closed: number;
  failed: number;
  reopened: number;
  newCount: number;
  notRetested: number;
  retested: number;
}

export interface AppendixDRow {
  code: string;
  title: string;
  statuses: { roundLabel: string; status: Status | 'Not yet found' | 'Not retested' }[];
}
