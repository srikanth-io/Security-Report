// Clients (screen 03). Table of clients with a row menu; "Add client" and
// "Edit" open the client dialog; delete asks for confirmation first.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Pencil, Plus, Trash2, Users } from '../components/icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Client } from '../lib/types';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { SearchInput } from '../components/ui/search-input';
import { Select } from '../components/ui/select';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Mono, Muted, Page, PageHeader, Stack } from '../components/page';
import { ClientFormDialog } from '../components/home/client-form-dialog';
import { ClientLogo } from '../components/client-logo';
import { useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { relativeTime } from '../components/home/format';
import { useToast } from '../providers/toast.provider';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table';
import { PagedRows } from '../components/ui/table-pager';

const t = ui.home.clients;

type Mode =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; client: Client }
  | { kind: 'delete'; client: Client };

export function ClientsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>({ kind: 'closed' });
  // ?new=1 (command center "New client", N C) opens the create dialog once.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('new') !== '1') return;
    setMode({ kind: 'create' });
    setParams((p) => {
      p.delete('new');
      return p;
    }, { replace: true });
  }, [params, setParams]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'with' | 'without' | 'draft'>('all');

  const q = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients/listClients'),
  });
  const engagements = useEngagementRows();

  const remove = useMutation({
    mutationFn: (client: Client) => api.del(`/clients/deleteClient/${client.id}`),
    onSuccess: (_data, client) => {
      qc.invalidateQueries({ queryKey: ['clients'] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      toast.success(t.remove.done, client.name);
      setMode({ kind: 'closed' });
    },
    onError: (e) => {
      toast.error(t.remove.failed, codeToText(e instanceof ApiError ? e.code : null, t.remove.failedBody));
      setMode({ kind: 'closed' });
    },
  });

  const all = q.data ?? [];
  const term = search.trim().toLowerCase();
  const filtered = all.filter((c) => {
    if (term && !c.name.toLowerCase().includes(term) && !c.shortCode.toLowerCase().includes(term)) return false;
    const count = c._count?.engagements ?? 0;
    if (filter === 'with') return count > 0;
    if (filter === 'without') return count === 0;
    if (filter === 'draft') return engagements.rows.some((r) => r.engagement.client.id === c.id && r.round?.status === 'draft');
    return true;
  });
  const addButton = (
    <Button size="icon" aria-label={t.add} onClick={() => setMode({ kind: 'create' })}>
      <Plus aria-hidden="true" />
    </Button>
  );

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.clients]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={addButton} />

        {/* Last-report dates and the draft filter come from here; without it they would look empty. */}
        {!q.isError && engagements.isError && <ErrorState onRetry={() => engagements.refetch()} />}
        {q.isLoading ? (
          <SectionCard title={t.listTitle}>
            <TableSkeleton label={t.loading} />
          </SectionCard>
        ) : q.isError ? (
          <ErrorState onRetry={() => q.refetch()} />
        ) : all.length === 0 ? (
          <EmptyState
            size="lg"
            icon={<Users aria-hidden="true" />}
            title={t.empty.title}
            body={t.empty.body}
          />
        ) : (
          <SectionCard
            title={t.listTitle}
            description={t.listDescription(filtered.length, all.length)}
            action={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="w-full sm:w-[280px]">
                <SearchInput
                  aria-label={t.searchLabel}
                  placeholder={t.searchPlaceholder}
                  value={search}
                  onSearch={setSearch}
                />
              </div>
              <div className="w-full sm:w-[220px]">
                <Select aria-label={t.filter.label} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                  <option value="all">{t.filter.all}</option>
                  <option value="with">{t.filter.withEngagements}</option>
                  <option value="without">{t.filter.noEngagements}</option>
                  <option value="draft">{t.filter.draft}</option>
                </Select>
              </div>
            </div>
            }
          >
            {filtered.length === 0 ? (
              <EmptyState title={t.noMatch.title} body={t.noMatch.body} />
            ) : (
              <PagedRows rows={filtered} resetKey={[term, filter]}>
                {(pageRows) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col" className="w-[34%]">{t.columns.name}</TableHead>
                        <TableHead scope="col" className="w-[14%]">{t.columns.code}</TableHead>
                        <TableHead scope="col" className="w-[16%]">{t.columns.engagements}</TableHead>
                        <TableHead scope="col" className="w-[22%]">{t.columns.lastReport}</TableHead>
                        <TableHead scope="col" className="row-actions-head w-[14%]">
                          <span className="sr-only">{t.columns.actions}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pageRows.map((c) => (
                        <TableRow key={c.id}>
                          <TableHead scope="row" className="font-medium">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <ClientLogo client={c} size="sm" />
                              <Link to={`/clients/${c.id}`} className="min-w-0 truncate">{c.name}</Link>
                            </span>
                          </TableHead>
                          <TableCell>
                            <Mono>{c.shortCode}</Mono>
                          </TableCell>
                          <TableCell>{c._count?.engagements ?? 0}</TableCell>
                          <TableCell>
                            {engagements.isLoading ? (
                              <Skeleton className="h-4 w-24" />
                            ) : (
                              <Muted>{lastReport(engagements.rows, c.id)}</Muted>
                            )}
                          </TableCell>
                          <TableCell className="row-actions text-right">
                            <RowMenu
                              label={t.rowActions(c.name)}
                              onEdit={() => setMode({ kind: 'edit', client: c })}
                              onDelete={() => setMode({ kind: 'delete', client: c })}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </PagedRows>
            )}
          </SectionCard>
        )}
      </Stack>

      <ClientFormDialog
        open={mode.kind === 'create' || mode.kind === 'edit'}
        initial={mode.kind === 'edit' ? mode.client : undefined}
        onClose={() => setMode({ kind: 'closed' })}
      />

      <ConfirmDialog
        open={mode.kind === 'delete'}
        onOpenChange={(o) => !o && !remove.isPending && setMode({ kind: 'closed' })}
        title={mode.kind === 'delete' ? t.remove.title(mode.client.name) : ''}
        description={t.remove.body}
        confirmLabel={t.remove.confirm}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        icon={<Trash2 aria-hidden="true" />}
        onConfirm={() => mode.kind === 'delete' && remove.mutate(mode.client)}
      />
    </Page>
  );
}

/** Latest round across a client's engagements: a draft first, then the newest issued one. */
function lastReport(rows: EngagementRow[], clientId: string): string | null {
  const own = rows.filter((r) => r.engagement.client.id === clientId && r.round);
  if (own.length === 0) return null;
  const draft = own.find((r) => r.round!.status === 'draft');
  if (draft) return t.lastReport.draft(draft.round!.label);
  const latest = [...own].sort((a, b) => (b.round!.issuedAt ?? '').localeCompare(a.round!.issuedAt ?? ''))[0]!;
  const when = relativeTime(latest.round!.issuedAt);
  return when ? t.lastReport.issued(latest.round!.label, when) : t.lastReport.issuedNoDate(latest.round!.label);
}

function RowMenu({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} label={ui.common.actions.rowActions}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent sideOffset={6} className="min-w-[160px]">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil aria-hidden="true" />
          {ui.common.actions.edit}
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={onDelete}>
          <Trash2 aria-hidden="true" />
          {ui.common.actions.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
