// Client detail (screen 03a): three derived stat cards and the client's
// engagements. Edit opens the same dialog as the clients list.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { FolderOpen, Plus, Pencil } from '../components/icons';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import type { Client } from '../lib/types';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Page, PageHeader, Stack, StatCard } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { ClientFormDialog } from '../components/home/client-form-dialog';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { useEngagementRows } from '../components/home/use-engagement-rows';

const t = ui.home.clientDetail;

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [editing, setEditing] = useState(false);

  const clients = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients/listClients'),
    enabled: !!id,
  });
  const { rows, isLoading, detailsLoading, isError, refetch } = useEngagementRows(id);

  if (!id) return <Navigate to="/clients" replace />;

  const client = clients.data?.find((c) => c.id === id) ?? null;
  const back = { to: '/clients', label: ui.common.back.clients };
  const crumbs = [ui.common.crumbs.home, ui.common.crumbs.clients, client?.name ?? t.fallbackCrumb];

  if (clients.isLoading) {
    return (
      <Page back={back} crumbs={crumbs}>
        <PageLoader label={t.loading} />
      </Page>
    );
  }
  if (clients.isError) {
    return (
      <Page back={back} crumbs={crumbs}>
        <ErrorState onRetry={() => clients.refetch()} />
      </Page>
    );
  }
  if (!client) {
    return (
      <Page back={back} crumbs={crumbs}>
        <EmptyState size="lg" title={t.notFoundTitle} body={t.notFoundBody} />
      </Page>
    );
  }

  const newEngagement = (
    <Button size="icon" aria-label={ui.home.newEngagementAction} asChild>
      <Link to={`/engagements/new?clientId=${id}`} className="no-underline">
        <Plus aria-hidden="true" />
      </Link>
    </Button>
  );
  const statsLoading = isLoading || detailsLoading;

  return (
    <Page back={back} crumbs={crumbs}>
      <Stack>
        <PageHeader
          title={client.name}
          subtitle={t.subtitle(client.shortCode, isLoading ? client._count?.engagements ?? 0 : rows.length)}
          actions={
            <>
              <Button variant="outline" size="icon" aria-label={ui.common.actions.edit} onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
              </Button>
              {newEngagement}
            </>
          }
        />

        {isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <>
            {statsLoading ? (
              <div role="status" aria-label={t.loading} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="h-[84px] rounded-2xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
                <StatCard label={t.stats.engagements} value={rows.length} />
                <StatCard label={t.stats.live} value={rows.reduce((n, r) => n + r.live, 0)} />
                <StatCard
                  label={t.stats.issued}
                  value={rows.reduce((n, r) => n + r.rounds.filter((x) => x.status === 'issued').length, 0)}
                />
              </div>
            )}

            {isLoading ? (
              <SectionCard title={t.engagements.title} description={t.engagements.description}>
                <TableSkeleton label={ui.home.engagementTable.loading} />
              </SectionCard>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<FolderOpen aria-hidden="true" />}
                title={t.engagements.emptyTitle}
                body={t.engagements.emptyBody}
                actions={newEngagement}
              />
            ) : (
              <SectionCard title={t.engagements.title} description={t.engagements.description}>
                <EngagementsTable rows={sortByStamp(rows)} columns={['environment']} detailsLoading={detailsLoading} />
              </SectionCard>
            )}
          </>
        )}
      </Stack>

      <ClientFormDialog open={editing} initial={client} onClose={() => setEditing(false)} />
    </Page>
  );
}
