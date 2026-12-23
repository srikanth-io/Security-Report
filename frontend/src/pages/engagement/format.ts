import { owaspTop10Label } from '../../lib/types';
import type { Round } from '../../lib/types';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "02 Dec 2026" from an ISO date or date-time. Empty string when unusable. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00.000Z` : iso);
  return Number.isNaN(d.getTime()) ? '' : dateFormat.format(d);
}

/** Today as YYYY-MM-DD, the format the API takes for report dates. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Finding code the API assigns next: F-001, F-034. */
export function findingCode(seq: number): string {
  return `F-${String(seq).padStart(3, '0')}`;
}

// Round labels are assigned by the API (rounds.service deriveLabel). These
// two mirror that rule so a dialog can name the round it is about to create.
export function nextRetestLabel(rounds: Round[]): string {
  return `R${rounds.filter((r) => r.kind === 'retest').length + 1}`;
}

/** The round a correction copies: the latest one that is not a correction. */
export function correctionSource(rounds: Round[]): Round | null {
  return [...rounds].sort((a, b) => b.seq - a.seq).find((r) => r.kind !== 'correction') ?? null;
}

export function nextCorrectionLabel(rounds: Round[], source: Round): string {
  const done = rounds.filter((r) => r.kind === 'correction' && r.label.startsWith(`${source.label}.`));
  return `${source.label}.${done.length + 1}`;
}

/** Draft round if there is one, else the latest. */
export function defaultRound(rounds: Round[]): Round | null {
  const sorted = [...rounds].sort((a, b) => b.seq - a.seq);
  return sorted.find((r) => r.status === 'draft') ?? sorted[0] ?? null;
}

/** "A01" from "A01:2025 Broken Access Control". */
export function owaspShort(ref: string | null | undefined): string {
  return ref ? owaspTop10Label(ref).split(/[:\s]/)[0] : '';
}
