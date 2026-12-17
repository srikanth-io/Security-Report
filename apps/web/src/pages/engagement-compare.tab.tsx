import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Minus,
  PlusCircle,
  RefreshCcw,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import type { Round } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';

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

/**
 * Round-to-round diff. Picks From (earlier) and To (later) from the
 * engagement's round list — the backend validates the ids and returns
 * five grouped lists plus a summary. "unchanged" is a count only; we
 * don't render the list because it's usually the large majority and
 * carrying it to the client wastes bytes — happy to break it out if
 * the user wants a drill-in later.
 */
export function CompareTab({ engagementId }: { engagementId: string }) {
  const roundsQ = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/rounds`),
  });

  const [fromId, setFromId] = useState<string>('');
  const [toId, setToId] = useState<string>('');

  // Default to the earliest round as From and latest as To once we know
  // what's available. The backend returns rounds sorted by seq, so the
  // list is in chronological order.
  useEffect(() => {
    if (!roundsQ.data || roundsQ.data.length < 2) return;
    if (!fromId) setFromId(roundsQ.data[0].id);
    if (!toId) setToId(roundsQ.data[roundsQ.data.length - 1].id);
  }, [roundsQ.data, fromId, toId]);

  const compareQ = useQuery({
    queryKey: ['compare', engagementId, fromId, toId],
    queryFn: () =>
      api.get<CompareVM>(
        `/engagements/${engagementId}/compare?from=${fromId}&to=${toId}`,
      ),
    enabled: !!fromId && !!toId && fromId !== toId,
  });

  const rounds = roundsQ.data ?? [];
  const sameRound = fromId === toId;

  if (roundsQ.isLoading) {
    return <p className="text-sm text-muted-foreground p-8">Loading…</p>;
  }
  if (rounds.length < 2) {
    return (
      <Card>
        <CardContent className="p-8 text-sm text-muted-foreground">
          Need at least two rounds to compare. Create a retest round first.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Compare rounds</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto] gap-4 items-end">
            <div className="space-y-1">
              <Label>From</Label>
              <Select value={fromId} onChange={(e) => setFromId(e.target.value)}>
                {rounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} {r.status === 'issued' ? '(issued)' : '(draft)'}
                  </option>
                ))}
              </Select>
            </div>
            <div className="hidden md:flex items-center pb-2 text-muted-foreground">
              <RefreshCcw className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <Label>To</Label>
              <Select value={toId} onChange={(e) => setToId(e.target.value)}>
                {rounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} {r.status === 'issued' ? '(issued)' : '(draft)'}
                  </option>
                ))}
              </Select>
            </div>
            <div className="hidden md:block" />
          </div>
          {sameRound && (
            <p className="text-xs text-destructive mt-3">
              Pick two different rounds to see the diff.
            </p>
          )}
        </CardContent>
      </Card>

      {compareQ.isLoading && !compareQ.data && (
        <p className="text-sm text-muted-foreground p-4">Computing diff…</p>
      )}
      {compareQ.isError && (
        <p className="text-sm text-destructive p-4">Compare unavailable.</p>
      )}

      {compareQ.data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <Stat label="New" count={compareQ.data.summary.newFindings} tone="warn" Icon={PlusCircle} />
            <Stat label="Closed" count={compareQ.data.summary.closed} tone="ok" Icon={CheckCircle2} />
            <Stat
              label="Re-opened"
              count={compareQ.data.summary.reopened}
              tone="reopen"
              Icon={AlertCircle}
            />
            <Stat
              label="Still open"
              count={compareQ.data.summary.stillOpen}
              tone="warn"
              Icon={AlertCircle}
            />
            <Stat
              label="Score changed"
              count={compareQ.data.summary.scoreChanged}
              tone="info"
              Icon={TrendingUp}
            />
            <Stat
              label="Unchanged"
              count={compareQ.data.summary.unchanged}
              tone="muted"
              Icon={Minus}
            />
          </div>

          <Section
            title="New in To"
            empty="No new findings."
            items={compareQ.data.newFindings}
            showScore={false}
          />
          <Section
            title="Closed in To"
            empty="Nothing closed."
            items={compareQ.data.closed}
            showScore={false}
          />
          <Section
            title="Re-opened in To"
            empty="No re-openings."
            items={compareQ.data.reopened}
            showScore={false}
          />
          <Section
            title="Still open"
            empty="Nothing still open."
            items={compareQ.data.stillOpen}
            showScore={false}
          />
          <Section
            title="Score changed"
            empty="No score changes."
            items={compareQ.data.scoreChanged}
            showScore
          />
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  count,
  tone,
  Icon,
}: {
  label: string;
  count: number;
  tone: 'ok' | 'warn' | 'reopen' | 'info' | 'muted';
  Icon: React.ComponentType<{ className?: string }>;
}) {
  const color =
    tone === 'ok'
      ? 'text-ok'
      : tone === 'warn'
      ? 'text-sev-medium'
      : tone === 'reopen'
      ? 'text-reopen'
      : tone === 'info'
      ? 'text-primary'
      : 'text-muted-foreground';
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <Icon className={cn('h-5 w-5', color)} />
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className={cn('text-2xl font-display font-semibold', color)}>{count}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  empty,
  items,
  showScore,
}: {
  title: string;
  empty: string;
  items: CompareItem[];
  showScore: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          {title}
          <span className="text-xs text-muted-foreground font-sans font-normal">
            {items.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground px-4 pb-4">{empty}</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {items.map((it) => (
                <tr key={it.code} className="border-t hover:bg-muted/20">
                  <td className="py-2 pl-4 pr-3 font-mono text-xs w-16">{it.code}</td>
                  <td className="py-2 px-3">{it.title}</td>
                  <td className="py-2 px-3 w-28">
                    <SeverityBadge severity={it.severity} />
                  </td>
                  <td className="py-2 px-3 w-32">
                    {it.fromStatus ? (
                      <StatusBadge status={it.fromStatus} />
                    ) : (
                      <span className="text-muted-foreground text-xs">not present</span>
                    )}
                  </td>
                  <td className="py-2 px-3 w-4 text-muted-foreground">→</td>
                  <td className="py-2 pr-4 pl-3 w-32">
                    {it.toStatus ? (
                      <StatusBadge status={it.toStatus} />
                    ) : (
                      <span className="text-muted-foreground text-xs">not present</span>
                    )}
                  </td>
                  {showScore && (
                    <td className="py-2 pr-4 pl-3 w-28 font-mono text-xs text-muted-foreground">
                      {it.fromScore ?? '—'} → {it.toScore ?? '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
