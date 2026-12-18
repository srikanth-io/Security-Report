// Dashboard (screens 02 and 02a). Four stat cards, the engagements table,
// then Recent activity and Needs attention. Everything is derived from
// existing endpoints; blocking checks come from /rounds/:id/validate for
// each draft round.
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
import { useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { relativeTime } from '../components/home/format';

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
    queryKey: ['audit', { limit: 8 }],
    queryFn: () => api.get<{ rows: AuditEntry[]; nextCursor: string | null }>('/audit/listAuditLog?limit=8'),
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
        ) : empty ? (
          <EmptyState
            size="lg"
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
          <>
            <Stats rows={rows} loading={isLoading || detailsLoading} />
            <SectionCard
              title={t.engagements.title}
              description={rows.length > 0 && rows.every((r) => r.stamp) ? t.engagements.sorted : undefined}
            >
              {isLoading ? (
                <TableSkeleton label={ui.home.engagementTable.loading} />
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
                entries={audit.data?.rows ?? []}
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
