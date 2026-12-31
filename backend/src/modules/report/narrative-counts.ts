import { fillCountTokens, type NarrativeCounts, type NarrativeVM } from '@security-report/shared';

const LIVE = new Set(['Potential', 'Confirmed', 'Retest Required', 'Retest Failed']);

export type CountedSnapshot = { status: string; severity: string; finding: { firstSeenRoundId: string } };

/** The numbers behind the narrative's count tokens; the report and the editor both use this. */
export function narrativeCounts(roundId: string, snapshots: CountedSnapshot[], testCasesRun: number): NarrativeCounts {
  const live = snapshots.filter((s) => LIVE.has(s.status));
  const ofSeverity = (severity: string) => live.filter((s) => s.severity === severity).length;
  const ofStatus = (status: string) => snapshots.filter((s) => s.status === status).length;
  return {
    live: live.length,
    critical: ofSeverity('Critical'),
    high: ofSeverity('High'),
    medium: ofSeverity('Medium'),
    low: ofSeverity('Low'),
    informational: ofSeverity('Informational'),
    closed: ofStatus('Closed'),
    retestFailed: ofStatus('Retest Failed'),
    newFindings: snapshots.filter((s) => s.finding.firstSeenRoundId === roundId).length,
    testCases: testCasesRun,
  };
}

/** Every narrative text with its count tokens filled in. */
export function fillNarrative(narrative: NarrativeVM, counts: NarrativeCounts): NarrativeVM {
  const out = { ...narrative };
  for (const key of Object.keys(out) as Array<keyof NarrativeVM>) {
    const text = out[key];
    if (text) out[key] = fillCountTokens(text, counts);
  }
  return out;
}
