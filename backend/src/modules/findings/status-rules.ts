import type { Status } from '@security-report/shared';

/**
 * The finding lifecycle state machine from CLAUDE.md §5.
 *
 * `from` is the previous round's snapshot status, or "New" when a finding
 * has not yet had a snapshot. `to` is the status being written.
 *
 * Rules that cross rounds (e.g. "Closed → Confirmed reproduces again") are
 * tagged as reopens so the caller can flag the UI. Evidence checks
 * ("Confirmed needs ≥1 evidence", "Closed needs after-evidence") are
 * enforced at round-issue validation, not here — so the tester can draft
 * freely and the final gate catches missing files.
 */

export type FromStatus = Status | 'New';

const TRANSITIONS: Record<FromStatus, Status[]> = {
  New: ['Potential', 'Not Confirmed', 'Informational'],
  Potential: ['Confirmed', 'False Positive', 'Informational', 'Not Confirmed'],
  'Not Confirmed': ['Confirmed', 'False Positive', 'Informational', 'Potential'],
  Confirmed: ['Retest Required', 'Informational', 'Closed'],
  'Retest Required': ['Closed', 'Retest Failed', 'Informational'],
  'Retest Failed': ['Retest Required', 'Informational'],
  Closed: ['Confirmed'],
  'False Positive': [],
  Informational: ['Potential', 'Confirmed'],
};

export function isAllowedTransition(from: FromStatus, to: Status): boolean {
  if (from === to) return true;
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function isReopen(from: FromStatus, to: Status): boolean {
  return from === 'Closed' && to === 'Confirmed';
}
