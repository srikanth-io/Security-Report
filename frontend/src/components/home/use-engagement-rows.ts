import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { isLive } from '../../lib/status';
import type { EngagementListItem, Round } from '../../lib/types';

// One loader for every home screen that lists engagements: the engagement
// list, each engagement's rounds, and the snapshots of its current round
// (the draft if there is one, otherwise the latest). Counts are derived here
// and never stored.
export type RoundSnapshot = {
  findingId: string;
  status: string;
  severity: string;
  cvssScore: number;
  cvssVector: string;
  finding?: { id: string; code: string; title: string; owaspTop10?: string | null };
};

export const COUNTED_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
type Counted = (typeof COUNTED_SEVERITIES)[number];

export type EngagementRow = {
  engagement: EngagementListItem;
  rounds: Round[];
  /** Current round: the draft, or the latest issued one. */
  round: Round | null;
  snapshots: RoundSnapshot[];
  counts: Record<Counted, number>;
  live: number;
  awaitingRetest: number;
  /** Latest timestamp the API gives for the current round, if any. */
  stamp: string | null;
};

type Stamped = { updatedAt?: string | null };

export function useEngagementRows(clientId?: string) {
  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements/listEngagements'),
  });

  const list = useMemo(
    () => (engagements.data ?? []).filter((e) => !clientId || e.client.id === clientId),
    [engagements.data, clientId],
  );

  const roundsQueries = useQueries({
    queries: list.map((e) => ({
      queryKey: ['rounds', e.id],
      queryFn: () => api.get<Round[]>(`/engagements/${e.id}/listRounds`),
    })),
  });

  const current = list.map((_, i) => {
    const sorted = [...(roundsQueries[i]?.data ?? [])].sort((a, b) => b.seq - a.seq);
    return sorted.find((r) => r.status === 'draft') ?? sorted[0] ?? null;
  });

  const snapshotQueries = useQueries({
    queries: current.map((round) => ({
      queryKey: ['snapshots', round?.id ?? 'none'],
      queryFn: () => api.get<RoundSnapshot[]>(`/rounds/${round!.id}/listSnapshots`),
      enabled: !!round,
    })),
  });

  const rows: EngagementRow[] = list.map((engagement, i) => {
    const rounds = roundsQueries[i]?.data ?? [];
    const round = current[i] ?? null;
    const snapshots = snapshotQueries[i]?.data ?? [];
    const counts: Record<Counted, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    let live = 0;
    let awaitingRetest = 0;
    for (const s of snapshots) {
      if (s.status === 'Retest Required') awaitingRetest += 1;
      if (!isLive(s.status)) continue;
      live += 1;
      if (s.severity in counts) counts[s.severity as Counted] += 1;
    }
    const stamp =
      (round as (Round & Stamped) | null)?.updatedAt ??
      round?.issuedAt ??
      (engagement as EngagementListItem & Stamped).updatedAt ??
      null;
    return { engagement, rounds, round, snapshots, counts, live, awaitingRetest, stamp };
  });

  return {
    rows,
    /** The engagement list itself is still loading. */
    isLoading: engagements.isLoading,
    /** Rounds or snapshots for at least one engagement are still loading. */
    detailsLoading: roundsQueries.some((q) => q.isLoading) || snapshotQueries.some((q) => q.isLoading),
    isError: engagements.isError,
    refetch: engagements.refetch,
  };
}
