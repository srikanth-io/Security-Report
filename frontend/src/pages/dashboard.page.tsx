// Dashboard (screens 02 and 02a). Four stat cards, the severity chart (click a
// slice or trend area to list its findings), the engagements table,
// then Recent activity and Needs attention. Everything is derived from
// existing endpoints; blocking checks come from /rounds/:id/validate for
// each draft round.
import { lazy, Suspense, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChartPie, ChevronRight, FolderOpen, Plus, TrendingUp, Users } from '../components/icons';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Card, CardDescription, CardTitle, SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Mono, Muted, Page, PageHeader, Stack, StatCard } from '../components/page';
import { engagementTabHref } from '../components/engagement-header';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { COUNTED_SEVERITIES, useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { SeverityDonut } from '../components/home/severity-donut';
import type { ChartSeverity } from '../components/home/chart-colors';
import { Sheet, SheetContent } from '../components/ui/sheet';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { isLive } from '../lib/status';
// recharts is only needed for the trend view, so it loads on demand.
const SeverityTrendChart = lazy(() => import('../components/home/severity-trend-chart').then((m) => ({ default: m.SeverityTrendChart })));
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { Tooltip } from '../components/ui/tooltip';

const t = ui.home.dashboard;


type ValidationItem = { code: string; entity?: string; label?: string };
type ValidationReport = { blocking: ValidationItem[]; warnings: ValidationItem[] };

export function DashboardPage() {
  const { rows, isLoading, detailsLoading, isError, refetch } = useEngagementRows();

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
            {/* Wrapping flex row: the severity chart (wide) beside Needs
                attention, Round status on its own row. Each card is as tall as
                its content; a card that renders nothing leaves an :empty
                wrapper, which is hidden, and its neighbour takes the width. */}
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-[3_1_520px] empty:hidden">
                <SeverityChart rows={rows} loading={isLoading || detailsLoading} />
              </div>
              <div className="min-w-0 flex-[2_1_320px] empty:hidden">
                <NeedsAttention rows={rows} loading={isLoading || detailsLoading} />
              </div>
              <div className="min-w-0 basis-full empty:hidden">
                <RoundStatusCard rows={rows} loading={isLoading || detailsLoading} />
              </div>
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
          </>
        )}
      </Stack>
    </Page>
  );
}




function RoundStatusCard({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const s = t.roundStatus;
  const withRound = rows.filter((r) => r.round);
  const draft = withRound.filter((r) => r.round?.status === 'draft').length;
  const issued = withRound.length - draft;
  const awaiting = rows.reduce((n, r) => n + r.awaitingRetest, 0);
  if (!loading && withRound.length === 0) return null;
  return (
    <SectionCard title={s.title} description={s.description}>
      {loading ? (
        <Skeleton className="h-[120px] rounded-xl" />
      ) : withRound.length === 0 ? (
        <Muted>{s.empty}</Muted>
      ) : (
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg border border-border p-3"><dt className="text-muted-foreground">{s.draft}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{draft}</dd></div>
          <div className="rounded-lg border border-border p-3"><dt className="text-muted-foreground">{s.issued}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{issued}</dd></div>
          <div className="rounded-lg border border-border p-3"><dt className="text-muted-foreground">{s.awaiting}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{awaiting}</dd></div>
        </dl>
      )}
    </SectionCard>
  );
}

function SeverityChart({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const b = t.breakdown;
  const [view, setView] = useState<'severity' | 'trend'>('severity');
  const [engagementId, setEngagementId] = useState('all');
  const [selected, setSelected] = useState<ChartSeverity | null>(null);
  const scoped = engagementId === 'all' ? rows : rows.filter((r) => r.engagement.id === engagementId);
  const totals = COUNTED_SEVERITIES.map((severity) => ({
    severity,
    n: scoped.reduce((acc, r) => acc + r.counts[severity], 0),
  }));
  const total = totals.reduce((acc, x) => acc + x.n, 0);
  if (!loading && rows.length === 0) return null;

  return (
    <Card className="flex flex-col gap-6 border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-[200px] flex-1 flex-col gap-2">
          <CardTitle>{view === 'trend' ? t.trend.title : b.title}</CardTitle>
          <CardDescription>{view === 'trend' ? t.trend.description : b.description}</CardDescription>
        </div>
        {/* One row: engagement picker on the left, icon view toggle on the right. */}
        <div className="flex shrink-0 flex-nowrap items-center gap-3">
          {view === 'severity' && rows.length > 0 && (
            <div className="m-fade-in w-[200px] min-w-0">
              <Select aria-label={b.picker} value={engagementId} onChange={(e) => setEngagementId(e.target.value)}>
                <option value="all">{b.allEngagements}</option>
                {rows.map((r) => (
                  <option key={r.engagement.id} value={r.engagement.id}>{r.engagement.title}</option>
                ))}
              </Select>
            </div>
          )}
          <ToggleGroup
            type="single"
            value={view}
            aria-label={t.title}
            className="shrink-0"
            onValueChange={(v) => { if (v) setView(v as 'severity' | 'trend'); }}
          >
            <Tooltip label={t.graphToggle.severity}>
              <ToggleGroupItem value="severity" aria-label={t.graphToggle.severity} className="w-8 px-0">
                <ChartPie aria-hidden="true" className="size-4" />
              </ToggleGroupItem>
            </Tooltip>
            <Tooltip label={t.graphToggle.trend}>
              <ToggleGroupItem value="trend" aria-label={t.graphToggle.trend} className="w-8 px-0">
                <TrendingUp aria-hidden="true" className="size-4" />
              </ToggleGroupItem>
            </Tooltip>
          </ToggleGroup>
        </div>
      </div>
      <div>
        {view === 'trend' ? (
          <Suspense fallback={<Skeleton className="h-[240px] rounded-xl" />}>
            <SeverityTrendChart onSelect={setSelected} />
          </Suspense>
        ) : loading ? (
          <Skeleton className="h-[180px] rounded-xl" />
        ) : (
          <>
            <SeverityDonut slices={totals} total={total} unit={b.unit} onSelect={setSelected} />
            {scoped.length === 1 && scoped[0].round && (
              <div className="mt-3"><Muted>{`${scoped[0].round.label} · ${scoped[0].round.status}`}</Muted></div>
            )}
          </>
        )}
      </div>
      {/* The trend covers every engagement, so its sheet does too. */}
      <SeverityFindingsSheet rows={view === 'trend' ? rows : scoped} severity={selected} onClose={() => setSelected(null)} />
    </Card>
  );
}

/**
 * Side sheet listing the live findings of one severity, taken from each
 * engagement's current round. Each row opens the finding editor.
 */
function SeverityFindingsSheet({
  rows,
  severity,
  onClose,
}: {
  rows: EngagementRow[];
  severity: ChartSeverity | null;
  onClose: () => void;
}) {
  const f = t.breakdown.findings;
  const items = severity
    ? rows.flatMap((r) =>
        r.round
          ? r.snapshots
              .filter((s) => s.severity === severity && isLive(s.status))
              .map((s) => ({ row: r, roundId: r.round!.id, snap: s }))
          : [],
      ).sort((a, b) => b.snap.cvssScore - a.snap.cvssScore)
    : [];
  return (
    <Sheet open={!!severity} onOpenChange={(o) => { if (!o) onClose(); }}>
      {severity && (
        <SheetContent title={f.title(severity)} description={f.description(items.length)}>
          {items.length === 0 ? (
            <Muted>{f.empty}</Muted>
          ) : (
            <ul className="m-stagger m-0 flex list-none flex-col gap-2.5 p-0">
              {items.map(({ row, roundId, snap }) => (
                <li key={`${row.engagement.id}-${snap.findingId}`}>
                  <Link
                    to={`/engagements/${row.engagement.id}/rounds/${roundId}/findings/${snap.findingId}`}
                    onClick={onClose}
                    className="m-lift flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 text-foreground no-underline hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {snap.finding?.code && <Mono className="text-muted-foreground">{snap.finding.code}</Mono>}
                          <span className="truncate text-sm font-semibold">{snap.finding?.title ?? snap.findingId}</span>
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{row.engagement.title}</div>
                      </div>
                      <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={snap.severity} />
                      <StatusBadge status={snap.status} />
                      <Mono className="ml-auto text-xs text-muted-foreground">{`${f.score} ${snap.cvssScore.toFixed(1)}`}</Mono>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

function Stats({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const s = t.stats;
  if (loading) {
    return (
      <div role="status" aria-label={s.loading} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[102px] rounded-2xl" />
        ))}
      </div>
    );
  }
  const drafts = rows.reduce((n, r) => n + r.rounds.filter((x) => x.status === 'draft').length, 0);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
      <StatCard label={s.active} value={rows.filter((r) => r.rounds.length > 0).length} note={s.activeNote(drafts)} />
      <StatCard label={s.live} value={rows.reduce((n, r) => n + r.live, 0)} note={s.liveNote} />
      <StatCard label={s.awaiting} value={rows.reduce((n, r) => n + r.awaitingRetest, 0)} note={s.awaitingNote} />
      <StatCard label={s.drafts} value={drafts} note={s.draftsNote} />
    </div>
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
  if (!checking && alerts.length === 0) return null;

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

