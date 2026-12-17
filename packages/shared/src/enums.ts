export const Severity = {
  Critical: 'Critical',
  High: 'High',
  Medium: 'Medium',
  Low: 'Low',
  Informational: 'Informational',
} as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export const Status = {
  Potential: 'Potential',
  Confirmed: 'Confirmed',
  NotConfirmed: 'Not Confirmed',
  RetestRequired: 'Retest Required',
  RetestFailed: 'Retest Failed',
  Closed: 'Closed',
  FalsePositive: 'False Positive',
  Informational: 'Informational',
  // Open decision: Risk Accepted as a 9th status
} as const;
export type Status = (typeof Status)[keyof typeof Status];

export const RoundKind = {
  Initial: 'initial',
  Retest: 'retest',
  Correction: 'correction',
} as const;
export type RoundKind = (typeof RoundKind)[keyof typeof RoundKind];

export const RemediationPriority = {
  Immediate: 'immediate',
  ShortTerm: 'short-term',
  LongTerm: 'long-term',
} as const;
export type RemediationPriority =
  (typeof RemediationPriority)[keyof typeof RemediationPriority];

export const EvidencePhase = {
  Before: 'before',
  After: 'after',
} as const;
export type EvidencePhase = (typeof EvidencePhase)[keyof typeof EvidencePhase];
