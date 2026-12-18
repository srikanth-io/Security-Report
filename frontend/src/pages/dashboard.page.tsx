import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  FileText,
  FolderOpen,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSession } from '../providers/session.provider';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { cn } from '../lib/utils';

type EngagementListItem = {
  id: string;
  title: string;
  targetName: string;
  classification: string;
  client: { id: string; name: string; shortCode: string };
  _count: { rounds: number; findings: number };
};

type Round = {
  id: string;
  seq: number;
  label: string;
  kind: 'initial' | 'retest' | 'correction';
  status: 'draft' | 'issued';
  reportDate: string | null;
  issuedAt: string | null;
};

type Snapshot = {
  findingId: string;
  status: string;
  severity: string;
  cvssScore: number;
  cvssVector: string;
};

type AuditEntry = {
  id: string;
  at: string;
  action: string;
  entity: string;
  entityId: string | null;
  status: number | null;
  actorUsername: string | null;
};

// Severity ordering shared across the tiles + the empty-row pills.
const SEVERITIES = ['Critical', 'High', 'Medium', 'Low', 'Informational'] as const;
type Severity = (typeof SEVERITIES)[number];

// Lifecycle statuses that still count against the risk posture (§5).
const LIVE_STATUSES = new Set(['Potential', 'Confirmed', 'Retest Required', 'Retest Failed']);

export function DashboardPage() {
  const { state } = useSession();
  const me = state.status === 'authed' ? state.me : null;
  const greetingName = me?.fullName || me?.username || '';

  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements'),
  });

  // Rounds per engagement run in parallel. Cached under their own keys so the
  // engagement detail page shares the same results without a refetch.
  const roundsQueries = useQueries({
    queries: (engagements.data ?? []).map((e) => ({
      queryKey: ['rounds', e.id],
      queryFn: () => api.get<Round[]>(`/engagements/${e.id}/rounds`),
      enabled: !!engagements.data,
    })),
  });

  // Each engagement's active round is the latest draft, else the latest issued.
  // Returned as null while that engagement's rounds are still loading, so we
  // don't try to count before the data is here.
  const activeRounds = useMemo(() => {
    if (!engagements.data) return [];
    return engagements.data.map((e, idx) => {
      const rounds = roundsQueries[idx]?.data;
      if (!rounds) return { engagement: e, round: null, rounds: [] };
      const sorted = [...rounds].sort((a, b) => b.seq - a.seq);
      const draft = sorted.find((r) => r.status === 'draft');
      const active = draft ?? sorted[0] ?? null;
      return { engagement: e, round: active, rounds };
    });
  }, [engagements.data, roundsQueries]);

  // Snapshots for each engagement's active round feed the severity tiles. We
  // only fetch when the round id is known so there's no wasted request before
  // the rounds query lands.
  const snapshotQueries = useQueries({
    queries: activeRounds.map(({ round }) => ({
      queryKey: ['snapshots', round?.id ?? 'none'],
      queryFn: () => api.get<Snapshot[]>(`/rounds/${round!.id}/snapshots`),
      enabled: !!round,
    })),
  });

  const totals = useMemo(() => {
    const result = {
      engagements: engagements.data?.length ?? 0,
      drafts: 0,
      issued: 0,
      liveFindings: 0,
      bySeverity: { Critical: 0, High: 0, Medium: 0, Low: 0, Informational: 0 } as Record<Severity, number>,
      loading: engagements.isLoading || roundsQueries.some((q) => q.isLoading) || snapshotQueries.some((q) => q.isLoading),
    };
    activeRounds.forEach(({ rounds }, idx) => {
      result.drafts += rounds.filter((r) => r.status === 'draft').length;
      result.issued += rounds.filter((r) => r.status === 'issued').length;
      const snapshots = snapshotQueries[idx]?.data ?? [];
      snapshots.forEach((s) => {
        if (!LIVE_STATUSES.has(s.status)) return;
        result.liveFindings += 1;
        if ((SEVERITIES as readonly string[]).includes(s.severity)) {
          result.bySeverity[s.severity as Severity] += 1;
        }
      });
    });
    return result;
  }, [engagements.data, engagements.isLoading, roundsQueries, activeRounds, snapshotQueries]);

  const audit = useQuery({
    queryKey: ['audit', { limit: 12 }],
    queryFn: () =>
      api.get<{ rows: AuditEntry[]; nextCursor: string | null }>('/audit?limit=12'),
  });

  const empty = engagements.data?.length === 0;

  return (
    <div className="p-8 space-y-6 max-w-7xl">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold">
            {greetingName ? `Welcome back, ${greetingName.split(/\s+/)[0]}` : 'Dashboard'}
          </h1>
          <p className="text-muted-foreground mt-1">
            Engagements in progress, live findings, and the latest activity on this workspace.
          </p>
        </div>
        <Button asChild>
          <Link to="/engagements/new">
            <Plus className="h-4 w-4 mr-2" />
            New engagement
          </Link>
        </Button>
      </header>

      {empty ? (
        <EmptyState />
      ) : (
        <>
          <KpiRow totals={totals} />
          <SeverityRow bySeverity={totals.bySeverity} total={totals.liveFindings} />
          <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6">
            <ActiveEngagements rows={activeRounds} snapshots={snapshotQueries.map((q) => q.data ?? null)} />
            <RecentActivity entries={audit.data?.rows ?? []} loading={audit.isLoading} />
          </div>
        </>
      )}
    </div>
  );
}

function KpiRow({
  totals,
}: {
  totals: {
    engagements: number;
    drafts: number;
    issued: number;
    liveFindings: number;
    loading: boolean;
  };
}) {
  const fmt = (n: number) => (totals.loading ? '—' : n.toString());
  return (
    <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatCard icon={FolderOpen} label="Engagements" value={fmt(totals.engagements)} />
      <StatCard icon={FileText} label="Draft rounds" value={fmt(totals.drafts)} tone="accent" />
      <StatCard icon={ShieldCheck} label="Issued reports" value={fmt(totals.issued)} tone="ok" />
      <StatCard icon={AlertTriangle} label="Live findings" value={fmt(totals.liveFindings)} tone="warn" />
    </section>
  );
}

function SeverityRow({
  bySeverity,
  total,
}: {
  bySeverity: Record<Severity, number>;
  total: number;
}) {
  return (
    <section>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Live findings by severity
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              {total} across all active rounds
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-5 gap-3">
            {SEVERITIES.map((sev) => (
              <SeverityTile key={sev} severity={sev} count={bySeverity[sev]} />
            ))}
          </div>
          {total > 0 && <SeverityBar bySeverity={bySeverity} total={total} />}
        </CardContent>
      </Card>
    </section>
  );
}

function SeverityTile({ severity, count }: { severity: Severity; count: number }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between">
        <SeverityBadge severity={severity} className={cn('text-xs', sevBadgeClass(severity))} />
      </div>
      <div className="font-display text-3xl font-semibold mt-3 tabular-nums">{count}</div>
    </div>
  );
}

function SeverityBar({
  bySeverity,
  total,
}: {
  bySeverity: Record<Severity, number>;
  total: number;
}) {
  return (
    <div className="mt-4">
      <div className="h-2 w-full rounded-full overflow-hidden flex bg-muted">
        {SEVERITIES.map((sev) => {
          const n = bySeverity[sev];
          if (n === 0) return null;
          const pct = (n / total) * 100;
          return (
            <div
              key={sev}
              className={sevBarClass(sev)}
              style={{ width: `${pct}%` }}
              title={`${sev}: ${n}`}
            />
          );
        })}
      </div>
    </div>
  );
}

function ActiveEngagements({
  rows,
  snapshots,
}: {
  rows: Array<{ engagement: EngagementListItem; round: Round | null; rounds: Round[] }>;
  snapshots: Array<Snapshot[] | null>;
}) {
  if (rows.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Engagements</CardTitle>
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link to="/engagements">
              View all
              <ArrowRight className="h-3 w-3 ml-1" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y">
          {rows.map(({ engagement, round, rounds }, idx) => {
            const snaps = snapshots[idx] ?? [];
            const live = snaps.filter((s) => LIVE_STATUSES.has(s.status)).length;
            const topSev = highestSeverity(snaps);
            return (
              <Link
                key={engagement.id}
                to={`/engagements/${engagement.id}`}
                className="block px-6 py-4 hover:bg-muted/50 transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{engagement.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {engagement.client?.name} · {engagement.targetName}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs">
                    {round ? (
                      <span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
                        {round.label}
                        <StatusBadgeSmall status={round.status} />
                      </span>
                    ) : rounds.length === 0 ? (
                      <span className="text-muted-foreground italic">No rounds</span>
                    ) : null}
                    {topSev && <SeverityBadge severity={topSev} className={cn('text-[10px]', sevBadgeClass(topSev))} />}
                    <span className="tabular-nums text-muted-foreground w-16 text-right">
                      {live} live
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function RecentActivity({ entries, loading }: { entries: AuditEntry[]; loading: boolean }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            Recent activity
          </CardTitle>
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link to="/settings">
              Audit log
              <ArrowRight className="h-3 w-3 ml-1" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading && <p className="text-xs text-muted-foreground">Loading…</p>}
        {!loading && entries.length === 0 && (
          <p className="text-xs text-muted-foreground">No audit entries yet.</p>
        )}
        {!loading && entries.length > 0 && (
          <ul className="space-y-3">
            {entries.map((e) => (
              <li key={e.id} className="text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono truncate">
                      <span className="text-foreground">{e.action}</span>
                      <span className="text-muted-foreground"> · {e.entity}</span>
                    </div>
                    <div className="text-muted-foreground mt-0.5">
                      {e.actorUsername ?? 'system'} · {formatRelative(e.at)}
                    </div>
                  </div>
                  {e.status != null && (
                    <span
                      className={cn(
                        'font-mono tabular-nums',
                        e.status >= 500
                          ? 'text-destructive'
                          : e.status >= 400
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-muted-foreground',
                      )}
                    >
                      {e.status}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <section>
      <Card>
        <CardContent className="py-16 text-center space-y-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <FolderOpen className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold">Start your first engagement</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              An engagement holds one test of one target for one client — scope, methodology,
              every round and every finding. You can pre-stock reusable finding templates in the
              library.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Button asChild>
              <Link to="/engagements/new">
                <Plus className="h-4 w-4 mr-2" />
                New engagement
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/library">
                <BookOpen className="h-4 w-4 mr-2" />
                Browse library
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: typeof FolderOpen;
  label: string;
  value: string;
  tone?: 'neutral' | 'accent' | 'ok' | 'warn';
}) {
  const toneClass =
    tone === 'accent'
      ? 'text-primary'
      : tone === 'ok'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'warn'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-muted-foreground';
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground">{label}</div>
          <Icon className={cn('h-4 w-4', toneClass)} />
        </div>
        <div className="font-display text-3xl font-semibold mt-2 tabular-nums">{value}</div>
      </CardContent>
    </Card>
  );
}

function StatusBadgeSmall({ status }: { status: 'draft' | 'issued' }) {
  return (
    <span
      className={cn(
        'inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium',
        status === 'issued'
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
      )}
    >
      {status}
    </span>
  );
}

// Severity classes mirror the report tokens (sev-*) so the dashboard and the
// generated PDF stay in step without a second palette.
function sevBadgeClass(sev: Severity) {
  switch (sev) {
    case 'Critical': return 'bg-sev-critical text-white';
    case 'High': return 'bg-sev-high text-white';
    case 'Medium': return 'bg-sev-medium text-black';
    case 'Low': return 'bg-sev-low text-black';
    case 'Informational': return 'bg-sev-info text-black';
  }
}

function sevBarClass(sev: Severity) {
  switch (sev) {
    case 'Critical': return 'bg-sev-critical';
    case 'High': return 'bg-sev-high';
    case 'Medium': return 'bg-sev-medium';
    case 'Low': return 'bg-sev-low';
    case 'Informational': return 'bg-sev-info';
  }
}

function highestSeverity(snaps: Snapshot[]): Severity | null {
  const live = snaps.filter((s) => LIVE_STATUSES.has(s.status));
  if (live.length === 0) return null;
  const order: Record<string, number> = { Critical: 5, High: 4, Medium: 3, Low: 2, Informational: 1 };
  const top = live.reduce((max, s) =>
    (order[s.severity] ?? 0) > (order[max.severity] ?? 0) ? s : max,
  );
  return (SEVERITIES as readonly string[]).includes(top.severity) ? (top.severity as Severity) : null;
}

function formatRelative(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const seconds = Math.round((now - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

// Keep tsc from flagging StatusBadge as an unused import now that the small
// variant handles the dashboard chip; the full component still lives in the
// tabs it was designed for.
void StatusBadge;
