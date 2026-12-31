// Client detail (screen 03a): three derived stat cards, contacts and notes,
// and the client's engagements. Edit opens the same dialog as the clients list.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { FolderOpen, Plus, Pencil } from '../components/icons';
import { ui } from '@security-report/content';
import { api } from '../lib/api';
import type { Client } from '../lib/types';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Muted, Page, PageHeader, Stack, StatCard } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { ClientFormDialog } from '../components/home/client-form-dialog';
import { ClientLogo } from '../components/client-logo';
import { EngagementsMap } from '../components/home/security-map';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { useEngagementRows } from '../components/home/use-engagement-rows';

const t = ui.home.clientDetail;
const f = ui.home.clients.form;

/** The company profile and report branding, as label / value pairs; blank fields are left out. */
function CompanyProfile({ client }: { client: Client }) {
  const rows: { label: string; value: React.ReactNode }[] = [];
  const add = (label: string, value: React.ReactNode | null | undefined) => {
    if (value) rows.push({ label, value });
  };
  add(f.legalName, client.legalName);
  add(f.registrationNo, client.registrationNo && <span className="font-mono">{client.registrationNo}</span>);
  add(f.address, client.address && <span className="whitespace-pre-wrap">{client.address}</span>);
  add(f.website, client.website && <a href={client.website} target="_blank" rel="noreferrer noopener" className="break-all">{client.website}</a>);
  add(f.email, client.email && <a href={`mailto:${client.email}`} className="break-all">{client.email}</a>);
  add(f.phone, client.phone && <a href={`tel:${client.phone.replace(/[^+\d]/g, '')}`}>{client.phone}</a>);
  add(
    f.brandColor,
    client.brandColor && (
      <span className="inline-flex items-center gap-2 font-mono">
        <span aria-hidden="true" className="h-4 w-4 rounded border border-border" style={{ background: client.brandColor }} />
        {client.brandColor}
      </span>
    ),
  );
  add(f.footer, client.reportFooter);
  add(f.disclaimer, client.reportDisclaimer && <span className="line-clamp-4 whitespace-pre-wrap">{client.reportDisclaimer}</span>);

  return (
    <SectionCard title={t.profile.title} description={t.profile.description}>
      <div className="flex flex-wrap items-start gap-5">
        <ClientLogo client={client} size="lg" className="!h-20 !w-32" />
        {rows.length === 0 ? (
          <Muted className="min-w-0 flex-1 self-center">{t.profile.empty}</Muted>
        ) : (
          <dl className="m-0 grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-x-5 gap-y-3 text-[13px]">
            {rows.map((r) => (
              <div key={r.label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{r.label}</dt>
                <dd className="m-0 min-w-0">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </SectionCard>
  );
}

/** Contacts and private notes; notes are left out when there are none. */
function ClientDetails({ client }: { client: Client }) {
  // An API from before contacts were added sends none.
  const contacts = client.contacts ?? [];
  return (
    <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
      <div className="min-w-0 flex-[3_1_420px]">
        <SectionCard title={t.contacts.title} description={t.contacts.description}>
          {contacts.length === 0 ? (
            <Muted>{t.contacts.empty}</Muted>
          ) : (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3 p-0">
              {contacts.map((c, i) => (
                <li key={i} className="flex min-w-0 flex-col gap-0.5 text-[13px]">
                  <span className="text-sm font-medium">{c.name}</span>
                  {c.role && <Muted>{c.role}</Muted>}
                  {c.email && <a href={`mailto:${c.email}`} className="w-fit max-w-full break-words py-0.5">{c.email}</a>}
                  {c.phone && <a href={`tel:${c.phone.replace(/[^+\d]/g, '')}`} className="w-fit py-0.5">{c.phone}</a>}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
      {client.notes && (
        <div className="min-w-0 flex-[2_1_300px]">
          <SectionCard title={t.notes.title} description={t.notes.description}>
            <p className="m-0 whitespace-pre-wrap text-sm">{client.notes}</p>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [editing, setEditing] = useState(false);

  const clients = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients/listClients'),
    enabled: !!id,
  });
  const { rows, isLoading, isError, refetch } = useEngagementRows(id);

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
  const statsLoading = isLoading;

  return (
    <Page back={back} crumbs={crumbs}>
      <Stack>
        <PageHeader
          title={
            <span className="flex min-w-0 items-center gap-3">
              <ClientLogo client={client} size="md" />
              <span className="min-w-0">{client.name}</span>
            </span>
          }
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
              <div role="status" aria-label={t.loading} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-[var(--section-gap)]">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="h-[84px] rounded-2xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-[var(--section-gap)]">
                <StatCard label={t.stats.engagements} value={rows.length} />
                <StatCard label={t.stats.live} value={rows.reduce((n, r) => n + r.live, 0)} />
                <StatCard
                  label={t.stats.issued}
                  value={rows.reduce((n, r) => n + r.rounds.filter((x) => x.status === 'issued').length, 0)}
                />
              </div>
            )}

            {rows.length > 0 && <EngagementsMap rows={rows} loading={false} eyebrow={client.name} />}
            <CompanyProfile client={client} />
            <ClientDetails client={client} />

            {isLoading ? (
              <SectionCard title={t.engagements.title} description={t.engagements.description}>
                <TableSkeleton label={ui.home.engagementTable.loading} />
              </SectionCard>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<FolderOpen aria-hidden="true" />}
                title={t.engagements.emptyTitle}
                body={t.engagements.emptyBody}
              />
            ) : (
              <SectionCard title={t.engagements.title} description={t.engagements.description}>
                <EngagementsTable rows={sortByStamp(rows)} columns={['environment']} />
              </SectionCard>
            )}
          </>
        )}
      </Stack>

      <ClientFormDialog open={editing} initial={client} onClose={() => setEditing(false)} />
    </Page>
  );
}
