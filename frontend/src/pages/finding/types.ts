import { owaspTop10Label } from '../../lib/types';
import type { EvidenceRow, RemediationItem, Snapshot, Step } from '../../lib/types';

/** Snapshot payload as the API returns it (no nested finding / round). */
export type RawSnapshot = Omit<Snapshot, 'finding' | 'round'> & { id?: string };

/** GET /findings/:id — the finding's identity fields. */
export type FindingDetail = {
  id: string;
  code: string;
  title: string;
  shortTitle: string | null;
  owaspTop10: string | null;
  owaspApi: string | null;
  cweIds: string[];
  affectedAsset: string | null;
  closureCriterion: string | null;
  parent: { id: string; code: string; title: string } | null;
  children: LinkedFinding[];
  related: LinkedFinding[];
};

export type LinkedFinding = { id: string; code: string; title: string };

/** GET /findings/getFindingHistory/:id — one row per round the finding has a snapshot in. */
export type HistoryRow = {
  id: string;
  status: string;
  severity: string;
  cvssScore: number;
  round: { id: string; seq: number; label: string; kind: string; status: 'draft' | 'issued' };
};

/**
 * Everything the editor's Save writes: the snapshot fields for this round
 * and the finding's identity fields. Evidence is not part of it — uploads
 * and caption edits are written straight away through their own endpoints.
 */
export type Draft = {
  status: string;
  cvssVector: string;
  description: string[];
  impact: string[];
  expectedResult: string;
  actualResult: string;
  roundNote: string;
  steps: Step[];
  remediation: RemediationItem[];
  title: string;
  shortTitle: string;
  affectedAsset: string;
  owaspTop10: string;
  owaspApi: string;
  cwe: string;
  closureCriterion: string;
};

export type DraftErrors = Partial<Record<'title' | 'description' | 'cvss' | 'steps' | 'remediation', string>>;

export type TabProps = {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  locked: boolean;
  errors: DraftErrors;
};

export function toDraft(snap: RawSnapshot, finding: FindingDetail): Draft {
  return {
    status: snap.status,
    cvssVector: snap.cvssVector ?? '',
    description: snap.description ?? [],
    impact: snap.impact ?? [],
    expectedResult: snap.expectedResult ?? '',
    actualResult: snap.actualResult ?? '',
    roundNote: snap.roundNote ?? '',
    steps: (snap.steps ?? []).map((s) => ({ order: s.order, text: s.text, command: s.command ?? '' })),
    remediation: (snap.remediation ?? []).map((r) => ({ order: r.order, priority: r.priority, text: r.text })),
    title: finding.title,
    shortTitle: finding.shortTitle ?? '',
    affectedAsset: finding.affectedAsset ?? '',
    owaspTop10: owaspTop10Label(finding.owaspTop10 ?? ''),
    owaspApi: finding.owaspApi ?? '',
    cwe: (finding.cweIds ?? []).join(', '),
    closureCriterion: finding.closureCriterion ?? '',
  };
}

export function parseCwe(text: string): string[] {
  return text
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export type { EvidenceRow };
