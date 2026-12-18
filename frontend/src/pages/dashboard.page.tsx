// Dashboard (screens 02 and 02a). Four stat cards, the engagements table,
// then Recent activity and Needs attention. Everything is derived from
// existing endpoints; blocking checks come from /rounds/:id/validate for
// each draft round.
import { lazy, Suspense, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, CheckSquare, FileText, FolderOpen, Plus, Upload, Users } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Muted, Page, PageHeader, Stack, StatCard } from '../components/page';
import { engagementTabHref } from '../components/engagement-header';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { COUNTED_SEVERITIES, useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { relativeTime } from '../components/home/format';
// recharts is only needed for the trend view, so it loads on demand.
const SeverityTrendChart = lazy(() => import('../components/home/severity-trend-chart').then((m) => ({ default: m.SeverityTrendChart })));
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';

const t = ui.home.dashboard;

type AuditEntry = {
  id: string;
  at: string;
  action: string;
  entity: string;
  entityId: string | null;
  status: number | null;
  actorUsername: string | null;
};

type ValidationItem = { code: string; entity?: string; label?: string };
type ValidationReport = { blocking: ValidationItem[]; warnings: ValidationItem[] };

export function DashboardPage() {
  const { rows, isLoading, detailsLoading, isError, refetch } = useEngagementRows();

  const audit = useQuery({
    queryKey: ['audit', 'recent'],
    queryFn: () => api.get<{ items: AuditEntry[] }>('/audit/listAuditLog?pageSize=8'),
  });

  const empty = !isLoading && !isError && rows.length === 0;
  const newEngagement = (
    <Button asChild>
      <Link to="/engagements/new" className="no-underline">
        <Plus aria-hidden="true" />
        {ui.home.newEngagementAction}
      </Link>
    </Button>
  );

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.dashboard]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={empty ? undefined : newEngagement} />

        {isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <>
            <Stats rows={rows} loading={isLoading || detailsLoading} />
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <SeverityChart rows={rows} loading={isLoading || detailsLoading} />
              <EngagementChart rows={rows} loading={isLoading || detailsLoading} />
            </div>
            <SectionCard
              title={t.engagements.title}
              description={rows.length > 0 && rows.every((r) => r.stamp) ? t.engagements.sorted : undefined}
            >
              {isLoading ? (
                <TableSkeleton label={ui.home.engagementTable.loading} />
              ) : empty ? (
                <EmptyState
                  icon={<FolderOpen aria-hidden="true" />}
                  title={t.empty.title}
                  body={t.empty.body}
                  actions={
                    <>
                      <Button asChild variant="outline">
                        <Link to="/clients" className="no-underline">
                          <Users aria-hidden="true" />
                          {t.empty.addClient}
                        </Link>
                      </Button>
                      {newEngagement}
                    </>
                  }
                />
              ) : (
                <EngagementsTable
                  rows={sortByStamp(rows)}
                  columns={['client', 'liveFindings']}
                  detailsLoading={detailsLoading}
                />
              )}
            </SectionCard>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <RecentActivity
                entries={audit.data?.items ?? []}
                loading={audit.isLoading}
                failed={audit.isError}
                onRetry={() => audit.refetch()}
              />
              <NeedsAttention rows={rows} loading={isLoading || detailsLoading} />
            </div>
          </>
        )}
      </Stack>
    </Page>
  );
}

const SEVERITY_TONE: Record<(typeof COUNTED_SEVERITIES)[number], string> = {
  Critical: 'text-sev-critical',
  High: 'text-sev-high',
  Medium: 'text-sev-medium',
  Low: 'text-sev-low',
};

const RING_R = 40;
const RING_WIDTH = 13;
const RING_LENGTH = 2 * Math.PI * RING_R;

type Severity = (typeof COUNTED_SEVERITIES)[number];

function SeverityChart({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const b = t.breakdown;
  const [view, setView] = useState<'severity' | 'trend'>('severity');
  const totals = COUNTED_SEVERITIES.map((severity) => ({
    severity,
    n: rows.reduce((acc, r) => acc + r.counts[severity], 0),
  }));
  const total = totals.reduce((acc, x) => acc + x.n, 0);

  // Each arc starts where the previous one ended.
  const arcs = totals.reduce<Array<{ severity: Severity; len: number; offset: number }>>((out, x) => {
    const prev = out[out.length - 1];
    const offset = prev ? prev.offset + prev.len : 0;
    out.push({ severity: x.severity, len: total ? (x.n / total) * RING_LENGTH : 0, offset });
    return out;
  }, []);

  return (
    <SectionCard
      title={view === 'trend' ? t.trend.title : b.title}
      description={view === 'trend' ? t.trend.description : b.description}
      action={!loading && total > 0 && view === 'severity' ? <Muted>{b.total(total)}</Muted> : undefined}
    >
      <div className="mb-4">
        <ToggleGroup
          type="single"
          value={view}
          aria-label={t.title}
          onValueChange={(v) => { if (v) setView(v as 'severity' | 'trend'); }}
        >
          <ToggleGroupItem value="severity">{t.graphToggle.severity}</ToggleGroupItem>
          <ToggleGroupItem value="trend">{t.graphToggle.trend}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === 'trend' ? (
        <Suspense fallback={<Skeleton className="h-[220px] rounded-xl" />}>
          <SeverityTrendChart />
        </Suspense>
      ) : loading ? (
        <Skeleton className="h-[170px] rounded-xl" />
      ) : (
        <div className="flex flex-wrap items-center gap-6">
          <div className="relative h-[150px] w-[150px] shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r={RING_R} fill="none" stroke="currentColor" strokeWidth={RING_WIDTH} className="text-muted" />
              {arcs.map(
                (arc) =>
                  arc.len > 0 && (
                    <circle
                      key={arc.severity}
                      cx="50"
                      cy="50"
                      r={RING_R}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={RING_WIDTH}
                      strokeDasharray={`${arc.len} ${RING_LENGTH - arc.len}`}
                      strokeDashoffset={-arc.offset}
                      className={SEVERITY_TONE[arc.severity]}
                    />
                  ),
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-semibold tabular-nums">{total}</span>
              <span className="text-xs text-muted-foreground">live</span>
            </div>
          </div>
          <div className="flex min-w-[180px] flex-1 flex-col gap-2.5">
            {totals.map(({ severity, n }) => (
              <div key={severity} className="flex items-center gap-2.5 text-sm">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full bg-current ${SEVERITY_TONE[severity]}`} aria-hidden="true" />
                <span className="flex-1">{severity}</span>
                <span className="font-semibold tabular-nums">{n}</span>
              </div>
            ))}
            {total === 0 && <Muted>{b.empty}</Muted>}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

function EngagementChart({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const c = t.engagementChart;
  const top = [...rows].sort((x, y) => y.live - x.live).slice(0, 6);
  const max = Math.max(1, ...top.map((r) => r.live));
  return (
    <SectionCard title={c.title} description={c.description}>
      {loading ? (
        <Skeleton className="h-[170px] rounded-xl" />
      ) : top.length === 0 || top.every((r) => r.live === 0) ? (
        <Muted>{c.empty}</Muted>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {top.map((r) => (
            <li key={r.engagement.id} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_32px] items-center gap-3 text-sm">
              <span className="truncate">{r.engagement.title}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="presentation">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(r.live / max) * 100}%` }} />
              </div>
              <span className="text-right font-semibold tabular-nums">{r.live}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function Stats({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const s = t.stats;
  if (loading) {
    return (
      <div role="status" aria-label={s.loading} className="grid grid-cols-4 gap-4 max-md:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[102px] rounded-2xl" />
        ))}
      </div>
    );
  }
  const drafts = rows.reduce((n, r) => n + r.rounds.filter((x) => x.status === 'draft').length, 0);
  return (
    <div className="grid grid-cols-4 gap-4 max-md:grid-cols-2">
      <StatCard label={s.active} value={rows.filter((r) => r.rounds.length > 0).length} note={s.activeNote(drafts)} />
      <StatCard label={s.live} value={rows.reduce((n, r) => n + r.live, 0)} note={s.liveNote} />
      <StatCard label={s.awaiting} value={rows.reduce((n, r) => n + r.awaitingRetest, 0)} note={s.awaitingNote} />
      <StatCard label={s.drafts} value={drafts} note={s.draftsNote} />
    </div>
  );
}

function RecentActivity({
  entries,
  loading,
  failed,
  onRetry,
}: {
  entries: AuditEntry[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const a = t.activity;
  return (
    <SectionCard title={a.title}>
      {loading ? (
        <div role="status" aria-label={a.loading} className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-5" />
          ))}
        </div>
      ) : failed ? (
        <ErrorState onRetry={onRetry} />
      ) : entries.length === 0 ? (
        <Muted>{a.empty}</Muted>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3">
              <ActivityIcon action={e.action} />
              <div className="min-w-0 flex-1 truncate">
                {/* Audit rows are action and entity pairs; shown as recorded. */}
                {a.line(e.action, a.subject(e.entity, e.entityId ? e.entityId.slice(0, 6) : null), e.actorUsername)}
              </div>
              <span className="whitespace-nowrap text-xs text-muted-foreground">{relativeTime(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function NeedsAttention({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const a = t.attention;
  const drafts = rows.filter((r) => r.round?.status === 'draft');
  const validations = useQueries({
    queries: drafts.map((r) => ({
      queryKey: ['validate', r.round!.id],
      queryFn: () => api.post<ValidationReport>(`/rounds/${r.round!.id}/validateRound`, {}),
    })),
  });

  const alerts = drafts.flatMap((row, i) => {
    const blocking = validations[i]?.data?.blocking ?? [];
    const first = blocking[0];
    if (!first) return [];
    const named = first.entity === 'finding' || first.entity === 'snapshot' ? first.label ?? null : null;
    return [
      {
        key: row.round!.id,
        to: engagementTabHref(row.engagement.id, 'preview', row.round!.id),
        title: a.blocking(row.engagement.title, row.round!.label, blocking.length),
        detail: a.detail(named, codeToText(first.code, a.unknownCheck)),
      },
    ];
  });
  const checking = loading || validations.some((q) => q.isLoading);

  return (
    <SectionCard title={a.title}>
      {checking && alerts.length === 0 ? (
        <div role="status" aria-label={a.loading} className="flex flex-col gap-2.5">
          <Skeleton className="h-[68px] rounded-xl" />
        </div>
      ) : alerts.length === 0 ? (
        <Alert variant="info" title={a.clearTitle}>
          {drafts.length > 0 ? a.clearBody : undefined}
        </Alert>
      ) : (
        <div className="flex flex-col gap-2.5">
          {alerts.map((x) => (
            <Link key={x.key} to={x.to} className="rounded-xl no-underline">
              <Alert variant="caution" title={x.title}>
                {x.detail}
              </Alert>
            </Link>
          ))}
        </div>
      )}
    </SectionCard>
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
  return <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />;
}
