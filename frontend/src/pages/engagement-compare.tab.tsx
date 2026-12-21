import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from '../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { FindingListItem, Round } from '../lib/types';
import { Alert } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Select } from '../components/ui/select';
import { Skeleton } from '../components/ui/misc';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { EmptyState, ErrorState, Field, Mono, Muted, Stack } from '../components/page';

type CompareItem = {
  code: string;
  title: string;
  severity: string;
  fromStatus: string | null;
  toStatus: string | null;
  fromScore?: number;
  toScore?: number;
};

type CompareVM = {
  engagementId: string;
  from: { id: string; label: string };
  to: { id: string; label: string };
  summary: {
    newFindings: number;
    closed: number;
    reopened: number;
    stillOpen: number;
    unchanged: number;
    scoreChanged: number;
  };
  newFindings: CompareItem[];
  closed: CompareItem[];
  reopened: CompareItem[];
  stillOpen: CompareItem[];
  scoreChanged: CompareItem[];
};

type Change = CompareItem & { reopened: boolean };

const INITIAL_SHOWN = 6;

/**
 * Round-to-round diff (L11). Picks From and To from the engagement's rounds;
 * the API returns grouped lists plus a summary. Each changed finding is one
 * card with its status change and, when the score moved, its CVSS change.
 * Unchanged findings are a count only.
 */
export function CompareTab({ engagementId }: { engagementId: string }) {
  const t = ui.engagement.compare;
  const roundsQ = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/listRounds`),
  });
  // Compare items carry codes only; the finding ids for the links come from here.
  const findingsQ = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
  });
  const idByCode = useMemo(() => new Map((findingsQ.data ?? []).map((f) => [f.code, f.id])), [findingsQ.data]);

  const [fromId, setFromId] = useState<string>('');
  const [toId, setToId] = useState<string>('');
  const [showAll, setShowAll] = useState(false);

  // Default to the earliest round as From and the latest as To. The API
  // returns rounds sorted by seq, so the list is in chronological order.
  useEffect(() => {
    if (!roundsQ.data || roundsQ.data.length < 2) return;
    if (!fromId) setFromId(roundsQ.data[0].id);
    if (!toId) setToId(roundsQ.data[roundsQ.data.length - 1].id);
  }, [roundsQ.data, fromId, toId]);

  const sameRound = !!fromId && fromId === toId;

  const compareQ = useQuery({
    queryKey: ['compare', engagementId, fromId, toId],
    queryFn: () => api.get<CompareVM>(`/engagements/${engagementId}/compareRounds?from=${fromId}&to=${toId}`),
    enabled: !!fromId && !!toId && !sameRound,
  });

  // One card per finding: reopened first, then closed, new, still open. A
  // score change on a still-open finding shows on that finding's card.
  const changes = useMemo<Change[]>(() => {
    const d = compareQ.data;
    if (!d) return [];
    const seen = new Set<string>();
    const out: Change[] = [];
    const push = (items: CompareItem[], reopened = false) => {
      for (const it of items) {
        if (seen.has(it.code)) continue;
        seen.add(it.code);
        out.push({ ...it, reopened });
      }
    };
    push(d.reopened, true);
    push(d.closed);
    push(d.newFindings);
    push(d.stillOpen.filter((it) => it.fromStatus !== it.toStatus || it.fromScore !== it.toScore));
    push(d.scoreChanged);
    return out;
  }, [compareQ.data]);

  if (roundsQ.isLoading) {
    return (
      <div role="status" aria-label={t.loadingRounds} className="flex gap-3">
        <Skeleton className="h-10 w-[180px]" />
        <Skeleton className="h-10 w-[180px]" />
      </div>
    );
  }
  if (roundsQ.isError) return <ErrorState onRetry={() => roundsQ.refetch()} />;

  const rounds = roundsQ.data ?? [];
  if (rounds.length < 2) return <EmptyState title={t.needTwoTitle} body={t.needTwoBody} />;

  const roundOptions = rounds.map((r) => (
    <option key={r.id} value={r.id}>
      {ui.common.round.option(r.label, r.status === 'issued' ? ui.common.round.issued : ui.common.round.draft)}
    </option>
  ));
  const s = compareQ.data?.summary;
  const visible = showAll ? changes : changes.slice(0, INITIAL_SHOWN);

  return (
    <Stack>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.from} htmlFor="compare-from" className="w-full sm:w-[180px]">
          <Select id="compare-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {roundOptions}
          </Select>
        </Field>
        <Field label={t.to} htmlFor="compare-to" className="w-full sm:w-[180px]">
          <Select id="compare-to" value={toId} onChange={(e) => setToId(e.target.value)}>
            {roundOptions}
          </Select>
        </Field>
      </div>

      {sameRound && (
        <Alert variant="warning" title={t.sameTitle}>
          {t.sameBody}
        </Alert>
      )}

      {compareQ.isLoading && !sameRound && (
        <div role="status" aria-label={t.loading} className="flex flex-col gap-4">
          <Skeleton className="h-6 w-80" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      )}
      {compareQ.isError && !sameRound && (
        <ErrorState
          message={
            compareQ.error instanceof ApiError
              ? codeToText(compareQ.error.code, ui.common.state.loadFailedBody)
              : undefined
          }
          onRetry={() => compareQ.refetch()}
        />
      )}

      {s && !sameRound && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="ok">{t.summary.closed(s.closed)}</Badge>
            <Badge tone="pur">{t.summary.reopened(s.reopened)}</Badge>
            <Badge tone="crit">{t.summary.added(s.newFindings)}</Badge>
            <Badge tone="high">{t.summary.stillOpen(s.stillOpen)}</Badge>
            <Badge tone="low">{t.summary.scoreChanged(s.scoreChanged)}</Badge>
            <Badge tone="neutral">{t.summary.unchanged(s.unchanged)}</Badge>
          </div>

          {changes.length === 0 && <EmptyState title={t.emptyTitle} body={t.emptyBody(s.unchanged + s.stillOpen)} />}

          {visible.map((it) => {
            const id = idByCode.get(it.code);
            const scoreMoved =
              it.fromScore !== undefined && it.toScore !== undefined && it.fromScore !== it.toScore;
            return (
              <Card key={it.code} className="p-[18px]">
                <div className="flex flex-wrap items-center gap-3">
                  {id ? (
                    <Link
                      to={`/engagements/${engagementId}/rounds/${toId}/findings/${id}`}
                      className="font-mono text-[13px] font-medium"
                    >
                      {it.code}
                    </Link>
                  ) : (
                    <Mono className="font-medium">{it.code}</Mono>
                  )}
                  <span className="font-medium">{it.title}</span>
                  <SeverityBadge severity={it.severity} />
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-3 text-[13px]">
                    <span className="w-[110px] shrink-0 text-muted-foreground">{t.status}</span>
                    {it.fromStatus ? <StatusBadge status={it.fromStatus} /> : <Muted>{t.notInRound}</Muted>}
                    <ArrowRight role="img" aria-label={t.changedTo} className="h-4 w-4 text-muted-foreground" />
                    {it.toStatus ? (
                      <StatusBadge status={it.toStatus} reopened={it.reopened} />
                    ) : (
                      <Muted>{t.notInRound}</Muted>
                    )}
                  </div>
                  {scoreMoved && (
                    <div className="flex flex-wrap items-center gap-3 text-[13px]">
                      <span className="w-[110px] shrink-0 text-muted-foreground">{t.cvss}</span>
                      <Mono className="text-muted-foreground">{it.fromScore?.toFixed(1)}</Mono>
                      <ArrowRight role="img" aria-label={t.changedTo} className="h-4 w-4 text-muted-foreground" />
                      <Mono>{it.toScore?.toFixed(1)}</Mono>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}

          {changes.length > INITIAL_SHOWN && (
            <div className="flex flex-wrap items-center gap-3">
              {!showAll && <Muted>{t.more(changes.length - INITIAL_SHOWN)}</Muted>}
              <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)}>
                {showAll ? t.showFewer : t.showAll}
              </Button>
            </div>
          )}
        </>
      )}
    </Stack>
  );
}
