import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { isLive } from '../../lib/status';
import type { EngagementListItem, Round } from '../../lib/types';

// One loader for every home screen that lists engagements. The API sends each
// engagement with its rounds and the findings of its current round (the draft
// if there is one, otherwise the latest) in one response, so the number of
// requests does not grow with the number of engagements. Counts are derived
// here and never stored.
export type RoundSnapshot = {
  findingId: string;
  status: string;
  severity: string;
  cvssScore: number;
  finding: { code: string; title: string; owaspTop10: string | null };
};

export type PortfolioRound = Pick<Round, 'id' | 'seq' | 'label' | 'kind' | 'status' | 'reportDate' | 'issuedAt'> & { updatedAt: string };

type PortfolioEntry = {
  engagement: EngagementListItem;
  rounds: PortfolioRound[];
  currentRoundId: string | null;
  snapshots: RoundSnapshot[];
  issuedOpen: { roundId: string; snapshots: RoundSnapshot[] } | null;
  testCases: Partial<Record<'pass' | 'fail' | 'not-tested' | 'n/a', number>>;
};

export const COUNTED_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
type Counted = (typeof COUNTED_SEVERITIES)[number];

export type EngagementRow = Omit<PortfolioEntry, 'currentRoundId'> & {
  /** Current round: the draft, or the latest issued one. */
  round: PortfolioRound | null;
  counts: Record<Counted, number>;
  live: number;
  awaitingRetest: number;
  /** Latest timestamp of the current round, if any. */
  stamp: string | null;
};

function toRow({ currentRoundId, ...entry }: PortfolioEntry): EngagementRow {
  const round = entry.rounds.find((r) => r.id === currentRoundId) ?? null;
  const counts: Record<Counted, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  let live = 0;
  let awaitingRetest = 0;
  for (const s of entry.snapshots) {
    if (s.status === 'Retest Required') awaitingRetest += 1;
    if (!isLive(s.status)) continue;
    live += 1;
    if (s.severity in counts) counts[s.severity as Counted] += 1;
  }
  return { ...entry, round, counts, live, awaitingRetest, stamp: round?.updatedAt ?? null };
}

export function useEngagementRows(clientId?: string) {
  const portfolio = useQuery({
    // Under 'engagements', so a change to any engagement refreshes this too.
    queryKey: ['engagements', 'portfolio'],
    queryFn: () => api.get<PortfolioEntry[]>('/dashboard/getPortfolio'),
    // Edits to rounds and findings do not name this list, so every visit checks again.
    staleTime: 0,
  });
  const rows = useMemo(
    () => (portfolio.data ?? []).filter((p) => !clientId || p.engagement.client.id === clientId).map(toRow),
    [portfolio.data, clientId],
  );

  return {
    rows,
    isLoading: portfolio.isLoading,
    /** Counts would be wrong, so screens show the error, not zeros. */
    isError: portfolio.isError,
    refetch: () => void portfolio.refetch(),
  };
}
