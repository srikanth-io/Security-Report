// Clients (screen 03). Table of clients with a row menu; "Add client" and
// "Edit" open the client dialog; delete asks for confirmation first.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Client } from '../lib/types';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Skeleton, Table, TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Mono, Muted, Page, PageHeader, Stack } from '../components/page';
import { ClientFormDialog } from '../components/home/client-form-dialog';
import { useEngagementRows, type EngagementRow } from '../components/home/use-engagement-rows';
import { relativeTime } from '../components/home/format';
import { useToast } from '../providers/toast.provider';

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
  const [search, setSearch] = useState('');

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
  const filtered = all.filter(
    (c) => !term || c.name.toLowerCase().includes(term) || c.shortCode.toLowerCase().includes(term),
  );
  const addButton = (
    <Button onClick={() => setMode({ kind: 'create' })}>
      <Plus aria-hidden="true" />
      {t.add}
    </Button>
  );

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.clients]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={addButton} />

        {all.length > 0 && (
          <div className="w-[280px] max-w-full">
            <Input
              type="search"
              aria-label={t.searchLabel}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}

        {q.isLoading ? (
          <Card className="p-2.5">
            <TableSkeleton label={t.loading} />
          </Card>
        ) : q.isError ? (
          <ErrorState onRetry={() => q.refetch()} />
        ) : all.length === 0 ? (
          <EmptyState
            size="lg"
            icon={<Users aria-hidden="true" />}
            title={t.empty.title}
            body={t.empty.body}
            actions={addButton}
          />
        ) : filtered.length === 0 ? (
          <EmptyState title={t.noMatch.title} body={t.noMatch.body} />
        ) : (
          <Card className="p-2.5">
            <Table>
              <thead>
                <tr>
                  <th scope="col" className="w-[34%]">{t.columns.name}</th>
                  <th scope="col" className="w-[14%]">{t.columns.code}</th>
                  <th scope="col" className="w-[16%]">{t.columns.engagements}</th>
                  <th scope="col" className="w-[22%]">{t.columns.lastReport}</th>
                  <th scope="col" className="w-[14%]">
                    <span className="sr-only">{t.columns.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="font-medium">
                      <Link to={`/clients/${c.id}`}>{c.name}</Link>
                    </th>
                    <td>
                      <Mono>{c.shortCode}</Mono>
                    </td>
                    <td>{c._count?.engagements ?? 0}</td>
                    <td>
                      {engagements.isLoading || engagements.detailsLoading ? (
                        <Skeleton className="h-4 w-24" />
                      ) : (
                        <Muted>{lastReport(engagements.rows, c.id)}</Muted>
                      )}
                    </td>
                    <td className="text-right">
                      <RowMenu
                        label={t.rowActions(c.name)}
                        onEdit={() => setMode({ kind: 'edit', client: c })}
                        onDelete={() => setMode({ kind: 'delete', client: c })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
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

const menuItem =
  'flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-muted [&_svg]:size-4';

function RowMenu({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="surface z-50 min-w-[160px] rounded-xl p-1.5 shadow-menu">
          <Menu.Item className={menuItem} onSelect={onEdit}>
            <Pencil aria-hidden="true" />
            {ui.common.actions.edit}
          </Menu.Item>
          <Menu.Item className={`${menuItem} text-sev-critical`} onSelect={onDelete}>
            <Trash2 aria-hidden="true" />
            {ui.common.actions.delete}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
