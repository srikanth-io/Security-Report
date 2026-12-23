import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { Trash2 } from '../../components/icons';
import { ErrorState, Muted } from '../../components/page';
import { InviteLinkDialog, type NewInvite } from '../../components/settings/invite-link-dialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { TableSkeleton } from '../../components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { useToast } from '../../providers/toast.provider';
import { errorText, formatDate } from './util';

// Companies on this instance. Only owners of the host company open this; it
// shows names and head counts, never another company's reports.
const t = ui.settings.companies;
const KEY = ['companies'];

type Companies = {
  companies: { id: string; name: string; isHost: boolean; createdAt: string; people: number }[];
  invites: { id: string; companyName: string; expiresAt: string }[];
};

export function CompaniesSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [link, setLink] = useState<NewInvite | null>(null);

  const list = useQuery({ queryKey: KEY, queryFn: () => api.get<Companies>('/organization/listCompanies') });
  const refreshList = () => void qc.invalidateQueries({ queryKey: KEY });
  const onError = (e: unknown) => void toast.error(t.failed, errorText(e));
  const invite = useMutation({
    mutationFn: () => api.post<NewInvite>('/organization/inviteCompany', { companyName: name.trim() }),
    onSuccess: (made) => {
      setName('');
      setLink(made);
      refreshList();
    },
    onError,
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.del(`/organization/cancelCompanyInvite/${id}`),
    onSuccess: refreshList,
    onError,
  });

  return (
    <>
      <SectionCard title={t.title} description={t.description}>
        <form
          className="mb-4 flex max-w-[460px] items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate();
          }}
        >
          <Input aria-label={t.name} placeholder={t.name} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" loading={invite.isPending} disabled={!name.trim() || !list.data /* a list still loading would miss it */}>{t.invite}</Button>
        </form>
        {list.isError ? (
          <ErrorState onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <TableSkeleton label={t.loading} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t.columns.company}</TableHead>
                <TableHead scope="col">{t.columns.people}</TableHead>
                <TableHead scope="col">{t.columns.since}</TableHead>
                <TableHead scope="col"><span className="sr-only">{t.columns.actions}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.companies.map((c) => (
                <TableRow key={c.id}>
                  <TableHead scope="row" className="font-medium">
                    {c.name} {c.isHost && <Badge>{t.host}</Badge>}
                  </TableHead>
                  <TableCell>{c.people}</TableCell>
                  <TableCell className="whitespace-nowrap"><Muted>{formatDate(c.createdAt)}</Muted></TableCell>
                  <TableCell />
                </TableRow>
              ))}
              {list.data.invites.map((i) => (
                <TableRow key={i.id}>
                  <TableHead scope="row" className="font-medium">
                    {i.companyName} <Muted>{t.pending}</Muted>
                  </TableHead>
                  <TableCell />
                  <TableCell className="whitespace-nowrap"><Muted>{t.expires(formatDate(i.expiresAt))}</Muted></TableCell>
                  <TableCell className="text-right">
                    <Button size="icon-sm" variant="ghost" aria-label={t.cancelInvite(i.companyName)} onClick={() => cancel.mutate(i.id)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
      <InviteLinkDialog invite={link} onClose={() => setLink(null)} />
    </>
  );
}
