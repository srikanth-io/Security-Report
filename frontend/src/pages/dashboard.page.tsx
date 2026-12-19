// Dashboard (screens 02 and 02a). Four stat cards, the engagements table,
// then Recent activity and Needs attention. Everything is derived from
// existing endpoints; blocking checks come from /rounds/:id/validate for
// each draft round.
import { lazy, Suspense, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { FolderOpen, Plus, Users } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Card, CardDescription, CardTitle, SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Muted, Page, PageHeader, Stack, StatCard } from '../components/page';
import { engagementTabHref } from '../components/engagement-header';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { COUNTED_SEVERITIES, useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { SeverityDonut } from '../components/home/severity-donut';
// recharts is only needed for the trend view, so it loads on demand.
const SeverityTrendChart = lazy(() => import('../components/home/severity-trend-chart').then((m) => ({ default: m.SeverityTrendChart })));
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';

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
            <div className="grid items-stretch gap-4 lg:grid-cols-2">
              <SeverityChart rows={rows} loading={isLoading || detailsLoading} />
              <EngagementChart rows={rows} loading={isLoading || detailsLoading} />
              <NeedsAttention rows={rows} loading={isLoading || detailsLoading} />
              <RoundStatusCard rows={rows} loading={isLoading || detailsLoading} />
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
  const scoped = engagementId === 'all' ? rows : rows.filter((r) => r.engagement.id === engagementId);
  const totals = COUNTED_SEVERITIES.map((severity) => ({
    severity,
    n: scoped.reduce((acc, r) => acc + r.counts[severity], 0),
  }));
  const total = totals.reduce((acc, x) => acc + x.n, 0);
  if (!loading && rows.length === 0) return null;

  return (
    <Card className="flex flex-col gap-6 border border-border p-[22px]">
      <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
        <div className="flex min-w-0 flex-col gap-2">
          <CardTitle>{view === 'trend' ? t.trend.title : b.title}</CardTitle>
          <CardDescription>{view === 'trend' ? t.trend.description : b.description}</CardDescription>
        </div>
        <div className="flex min-w-0 flex-col items-stretch gap-4 sm:items-end">
          <ToggleGroup
            type="single"
            value={view}
            aria-label={t.title}
            onValueChange={(v) => { if (v) setView(v as 'severity' | 'trend'); }}
          >
            <ToggleGroupItem value="severity">{t.graphToggle.severity}</ToggleGroupItem>
            <ToggleGroupItem value="trend">{t.graphToggle.trend}</ToggleGroupItem>
          </ToggleGroup>
          {view === 'severity' && rows.length > 0 && (
            <div className="w-full min-w-[160px] max-w-[220px]">
              <Select aria-label={b.picker} value={engagementId} onChange={(e) => setEngagementId(e.target.value)}>
                <option value="all">{b.allEngagements}</option>
                {rows.map((r) => (
                  <option key={r.engagement.id} value={r.engagement.id}>{r.engagement.title}</option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </div>
      <div>
        {view === 'trend' ? (
          <Suspense fallback={<Skeleton className="h-[240px] rounded-xl" />}>
            <SeverityTrendChart />
          </Suspense>
        ) : loading ? (
          <Skeleton className="h-[180px] rounded-xl" />
        ) : (
          <>
            <SeverityDonut slices={totals} total={total} unit={b.unit} />
            {scoped.length === 1 && scoped[0].round && (
              <div className="mt-3"><Muted>{`${scoped[0].round.label} · ${scoped[0].round.status}`}</Muted></div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function EngagementChart({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const c = t.engagementChart;
  const top = [...rows].sort((x, y) => y.live - x.live).slice(0, 6);
  const max = Math.max(1, ...top.map((r) => r.live));
  const hasData = top.some((r) => r.live > 0);
  if (!loading && !hasData) return null;
  return (
    <SectionCard title={c.title} description={c.description}>
      {loading ? (
        <Skeleton className="h-[170px] rounded-xl" />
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

