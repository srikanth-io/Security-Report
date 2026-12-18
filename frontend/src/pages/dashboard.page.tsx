// Dashboard — v2 design (Dec 2026 refresh).
// Header: title + CTA. Four KPIs across. Engagements table (round, status,
// live findings as 4 severity pills, last updated). Two-up: Recent activity
// + Needs attention. Everything comes from existing endpoints; blocking-check
// alerts fan /rounds/:id/validate across each draft in parallel.
import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckSquare,
  FileText,
  FolderOpen,
  Info,
  Plus,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';

type EngagementListItem = {
  id: string;
  title: string;
  targetName: string;
  classification: string;
  updatedAt?: string;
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
  updatedAt?: string;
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

type ValidationReport = {
  blocking: Array<{ code: string; message?: string; findingCode?: string }>;
  warnings: Array<{ code: string; message?: string }>;
};

const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
type SevKey = (typeof SEVERITIES)[number];
const SEV_META: Record<SevKey, { label: string; pill: string }> = {
  Critical: { label: 'Critical', pill: 'pill-sev-critical' },
  High: { label: 'High', pill: 'pill-sev-high' },
  Medium: { label: 'Medium', pill: 'pill-sev-medium' },
  Low: { label: 'Low', pill: 'pill-sev-low' },
};

const LIVE_STATUSES = new Set(['Potential', 'Confirmed', 'Retest Required', 'Retest Failed']);

export function DashboardPage() {
  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements'),
  });

  const roundsQueries = useQueries({
    queries: (engagements.data ?? []).map((e) => ({
      queryKey: ['rounds', e.id],
      queryFn: () => api.get<Round[]>(`/engagements/${e.id}/rounds`),
      enabled: !!engagements.data,
    })),
  });

  const activeRounds = useMemo(() => {
    if (!engagements.data) return [];
    return engagements.data.map((e, idx) => {
      const rounds = roundsQueries[idx]?.data ?? [];
      const sorted = [...rounds].sort((a, b) => b.seq - a.seq);
      const draft = sorted.find((r) => r.status === 'draft');
      const active = draft ?? sorted[0] ?? null;
      return { engagement: e, round: active, rounds };
    });
  }, [engagements.data, roundsQueries]);

  const snapshotQueries = useQueries({
    queries: activeRounds.map(({ round }) => ({
      queryKey: ['snapshots', round?.id ?? 'none'],
      queryFn: () => api.get<Snapshot[]>(`/rounds/${round!.id}/snapshots`),
      enabled: !!round,
    })),
  });

  // Fan /validate across every draft round so the Needs-attention card can
  // speak concretely. Cached per-round so the Preview-and-issue screen reuses.
  const draftRoundIds = useMemo(
    () =>
      activeRounds
        .map(({ round }) => round)
        .filter((r): r is Round => !!r && r.status === 'draft')
        .map((r) => r.id),
    [activeRounds],
  );
  const validationQueries = useQueries({
    queries: draftRoundIds.map((id) => ({
      queryKey: ['validate', id],
      queryFn: () => api.post<ValidationReport>(`/rounds/${id}/validate`, {}),
    })),
  });

  const totals = useMemo(() => {
    const result = {
      activeEngagements: 0,
      liveFindings: 0,
      awaitingRetest: 0,
      draftRounds: 0,
    };
    activeRounds.forEach(({ rounds }, idx) => {
      // Active = has at least one round (draft or issued).
      if (rounds.length > 0) result.activeEngagements += 1;
      result.draftRounds += rounds.filter((r) => r.status === 'draft').length;
      const snaps = snapshotQueries[idx]?.data ?? [];
      snaps.forEach((s) => {
        if (LIVE_STATUSES.has(s.status)) result.liveFindings += 1;
        if (s.status === 'Retest Required') result.awaitingRetest += 1;
      });
    });
    return result;
  }, [activeRounds, snapshotQueries]);

  const audit = useQuery({
    queryKey: ['audit', { limit: 8 }],
    queryFn: () =>
      api.get<{ rows: AuditEntry[]; nextCursor: string | null }>('/audit?limit=8'),
  });

  const loading =
    engagements.isLoading ||
    roundsQueries.some((q) => q.isLoading) ||
    snapshotQueries.some((q) => q.isLoading);

  const empty = !loading && (engagements.data?.length ?? 0) === 0;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Every engagement and where it stands.</p>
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
          <KpiRow totals={totals} loading={loading} />
          <EngagementsTable rows={activeRounds} snapshots={snapshotQueries.map((q) => q.data ?? null)} loading={loading} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RecentActivity entries={audit.data?.rows ?? []} loading={audit.isLoading} />
            <NeedsAttention
              activeRounds={activeRounds}
              validations={validationQueries.map((q) => q.data ?? null)}
            />
          </div>
        </>
      )}
    </div>
  );
}

function KpiRow({
  totals,
  loading,
}: {
  totals: { activeEngagements: number; liveFindings: number; awaitingRetest: number; draftRounds: number };
  loading: boolean;
}) {
  const fmt = (n: number) => (loading ? '—' : n.toString());
  return (
    <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <Kpi label="Active engagements" value={fmt(totals.activeEngagements)} sub={`${totals.draftRounds} in draft round`} />
      <Kpi label="Live findings" value={fmt(totals.liveFindings)} sub="across all engagements" />
      <Kpi label="Awaiting retest" value={fmt(totals.awaitingRetest)} sub="client reported fixes" />
      <Kpi label="Draft rounds" value={fmt(totals.draftRounds)} sub="not issued yet" />
    </section>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="font-display text-3xl font-bold leading-[1.2] tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function EngagementsTable({
  rows,
  snapshots,
  loading,
}: {
  rows: Array<{ engagement: EngagementListItem; round: Round | null; rounds: Round[] }>;
  snapshots: Array<Snapshot[] | null>;
  loading: boolean;
}) {
  return (
    <section className="rounded-lg border bg-card p-5">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold">Engagements</h3>
          <div className="text-[13px] text-muted-foreground">Sorted by last update</div>
        </div>
      </header>
      {loading && rows.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <Th>Engagement</Th>
                <Th>Client</Th>
                <Th>Round</Th>
                <Th>Status</Th>
                <Th>Live findings</Th>
                <Th>Updated</Th>
              </tr>
            </thead>
            <tbody>
              {[...rows]
                .sort((a, b) => {
                  const au = a.round?.updatedAt ?? a.engagement.updatedAt ?? '';
                  const bu = b.round?.updatedAt ?? b.engagement.updatedAt ?? '';
                  return bu.localeCompare(au);
                })
                .map(({ engagement, round }, idx) => {
                  const snaps = snapshots[idx] ?? [];
                  const counts = countBySeverity(snaps);
                  return (
                    <tr key={engagement.id}>
                      <Td className="font-medium">
                        <Link to={`/engagements/${engagement.id}`} className="hover:underline">
                          {engagement.title}
                        </Link>
                      </Td>
                      <Td>{engagement.client?.name}</Td>
                      <Td>
                        <span className="font-mono text-[13px] text-muted-foreground">
                          {round?.label ?? '—'}
                        </span>
                      </Td>
                      <Td>{round ? <RoundStatusPill status={round.status} /> : null}</Td>
                      <Td>
                        <div className="flex items-center gap-1">
                          {SEVERITIES.map((s) => (
                            <Pill key={s} className={SEV_META[s].pill} title={`${s}: ${counts[s]}`}>
                              {counts[s]}
                            </Pill>
                          ))}
                        </div>
                      </Td>
                      <Td className="text-muted-foreground text-[13px]">
                        {formatRelative(round?.updatedAt ?? engagement.updatedAt ?? '')}
                      </Td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RecentActivity({ entries, loading }: { entries: AuditEntry[]; loading: boolean }) {
  return (
    <section className="rounded-lg border bg-card p-5">
      <header className="mb-4 flex items-center gap-2">
        <Activity className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-display text-base font-semibold">Recent activity</h3>
      </header>
      {loading && <p className="text-xs text-muted-foreground">Loading…</p>}
      {!loading && entries.length === 0 && (
        <p className="text-xs text-muted-foreground">No audit entries yet.</p>
      )}
      {!loading && entries.length > 0 && (
        <ul className="flex flex-col gap-3">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3">
              <ActivityIcon action={e.action} />
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate">{describe(e)}</div>
              </div>
              <span className="text-xs text-muted-foreground">{formatRelative(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NeedsAttention({
  activeRounds,
  validations,
}: {
  activeRounds: Array<{ engagement: EngagementListItem; round: Round | null; rounds: Round[] }>;
  validations: Array<ValidationReport | null>;
}) {
  const drafts = activeRounds.filter(({ round }) => round && round.status === 'draft');
  const alerts = drafts
    .map((row, i) => {
      // validations is positional over draftRoundIds in the parent — look up
      // by index of this draft within the draft list.
      const v = validations[i];
      if (!v) return null;
      if (v.blocking.length === 0) return null;
      const first = v.blocking[0];
      return {
        engagementId: row.engagement.id,
        label: `${row.engagement.title} · ${row.round!.label}`,
        count: v.blocking.length,
        detail: first.message ?? first.code,
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <section className="rounded-lg border bg-card p-5">
      <header className="mb-4 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-display text-base font-semibold">Needs attention</h3>
      </header>
      {alerts.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md border bg-card px-4 py-3 text-sm text-muted-foreground">
          <Info className="h-4 w-4" />
          Nothing blocking right now.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {alerts.map((a) => (
            <Link
              key={a.engagementId}
              to={`/engagements/${a.engagementId}`}
              className="flex gap-3 rounded-md border border-sev-high/40 bg-card px-4 py-3 text-sm text-sev-high transition hover:bg-sev-high/5"
            >
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div className="text-foreground">
                <div className="text-sm font-medium">
                  {a.label} has {a.count} blocking {a.count === 1 ? 'check' : 'checks'}
                </div>
                <div className="text-[13px] text-muted-foreground">{a.detail}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function EmptyState() {
  return (
    <section className="rounded-lg border bg-card">
      <div className="space-y-6 py-16 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <FolderOpen className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold">Start your first engagement</h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            An engagement holds one test of one target for one client — scope, methodology, every
            round and every finding. You can pre-stock reusable finding templates in the library.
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
      </div>
    </section>
  );
}

// ─── primitives ─────────────────────────────────────────────────────────────

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="border-b border-border px-3 py-2.5 text-left text-[13px] font-medium text-muted-foreground">
      {children}
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={cn('border-b border-border px-3 py-2.5 align-middle text-sm', className)}>
      {children}
    </td>
  );
}

function Pill({ children, className, title }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-[1px] text-xs font-medium leading-[1.6]',
        className,
      )}
    >
      {children}
    </span>
  );
}

function RoundStatusPill({ status }: { status: 'draft' | 'issued' }) {
  return (
    <Pill className={status === 'issued' ? 'pill-state-ok' : 'pill-sev-medium'}>
      {status === 'issued' ? 'Issued' : 'Draft'}
    </Pill>
  );
}

function ActivityIcon({ action }: { action: string }) {
  const Icon =
    action.includes('upload') || action.includes('evidence')
      ? Upload
      : action.includes('issue') || action.includes('lock')
      ? FileText
      : action.includes('close') || action.includes('resolve')
      ? CheckSquare
      : Activity;
  return <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function countBySeverity(snaps: Snapshot[]): Record<SevKey, number> {
  const out: Record<SevKey, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  for (const s of snaps) {
    if (!LIVE_STATUSES.has(s.status)) continue;
    if (s.severity === 'Critical' || s.severity === 'High' || s.severity === 'Medium' || s.severity === 'Low') {
      out[s.severity] += 1;
    }
  }
  return out;
}

function describe(e: AuditEntry): string {
  // Audit rows are opaque action/entity pairs. Render a short human-ish line
  // without inventing text — keeps us honest about what the log actually says.
  const subject = e.entityId ? `${e.entity}#${e.entityId.slice(0, 6)}` : e.entity;
  const actor = e.actorUsername ? ` by ${e.actorUsername}` : '';
  return `${e.action} ${subject}${actor}`;
}

function formatRelative(iso: string): string {
  if (!iso) return '—';
  const now = Date.now();
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const seconds = Math.round((now - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.round(days / 7)}w ago`;
  return new Date(iso).toLocaleDateString();
}
