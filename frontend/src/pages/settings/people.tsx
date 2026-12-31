import { useKeptDraft } from '../../lib/kept-draft';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api } from '../../lib/api';
import { RowMenu } from '../../components/engagement/row-menu';
import { ShieldCheck, Trash2, UserRound } from '../../components/icons';
import { ErrorState, Muted } from '../../components/page';
import { InviteLinkDialog, type NewInvite } from '../../components/settings/invite-link-dialog';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { IssuerCard } from '../../components/settings/issuer-card';
import { TableSkeleton } from '../../components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { PagedRows } from '../../components/ui/table-pager';
import { useSession } from '../../providers/session.provider';
import { useToast } from '../../providers/toast.provider';
import { errorText, formatDate } from './util';

// People: who can open this company's data. Owners only.
const t = ui.settings.people;
const KEY = ['people'];

type Role = 'owner' | 'member';
type Member = {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  role: Role;
  lastLoginAt: string | null;
  totpEnabled: boolean;
};
type PendingInvite = { id: string; role: Role; expiresAt: string };
type AccountRequest = { id: string; username: string; fullName: string | null; email: string; createdAt: string };
type People = { members: Member[]; invites: PendingInvite[]; requests?: AccountRequest[] };

export function PeopleSection() {
  const { state } = useSession();
  const me = state.status === 'authed' ? state.me : null;
  const qc = useQueryClient();
  const toast = useToast();
  const [link, setLink] = useState<NewInvite | null>(null);
  // Optional: when filled, the backend also emails the join link to this address.
  const [email, setEmail] = useState('');
  useKeptDraft({ key: 'invite', value: email, restore: setEmail });
  const [removing, setRemoving] = useState<Member | null>(null);

  const people = useQuery({ queryKey: KEY, queryFn: () => api.get<People>('/organization/listMembers') });
  const after = {
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: unknown) => void toast.error(t.failed, errorText(e)),
  };
  const invite = useMutation({
    mutationFn: (role: Role) => api.post<NewInvite>('/organization/inviteMember', { role, email: email.trim() || undefined }),
    onSuccess: (made) => {
      setLink(made);
      setEmail('');
      after.onSuccess();
    },
    onError: after.onError,
  });
  const cancel = useMutation({ mutationFn: (id: string) => api.del(`/organization/cancelInvite/${id}`), ...after });
  const approve = useMutation({
    mutationFn: ({ request, role }: { request: AccountRequest; role: Role }) => api.post(`/organization/approveRequest/${request.id}`, { role }),
    onSuccess: (_, { request }) => {
      toast.success(t.approved(request.username));
      after.onSuccess();
    },
    onError: after.onError,
  });
  const decline = useMutation({ mutationFn: (id: string) => api.del(`/organization/declineRequest/${id}`), ...after });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) => api.patch(`/organization/updateMember/${id}`, { role }),
    ...after,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/organization/removeMember/${id}`),
    onSuccess: after.onSuccess,
    onError: after.onError,
    onSettled: () => setRemoving(null),
  });

  const requestRow = (r: AccountRequest) => (
    <TableRow key={r.id}>
      <TableHead scope="row" className="font-medium">
        {r.fullName || r.username}
        <div className="break-all text-xs font-normal text-muted-foreground">{r.email}</div>
      </TableHead>
      <TableCell><Badge>{t.waiting}</Badge></TableCell>
      <TableCell />
      <TableCell className="whitespace-nowrap"><Muted>{t.asked(formatDate(r.createdAt))}</Muted></TableCell>
      <TableCell className="row-actions text-right">
        <RowMenu
          label={t.actionsFor(r.username)}
          items={[
            { label: t.approveMember, icon: <UserRound aria-hidden="true" />, onSelect: () => approve.mutate({ request: r, role: 'member' }) },
            { label: t.approveOwner, icon: <ShieldCheck aria-hidden="true" />, onSelect: () => approve.mutate({ request: r, role: 'owner' }) },
            { label: t.decline, icon: <Trash2 aria-hidden="true" />, destructive: true, onSelect: () => decline.mutate(r.id) },
          ]}
        />
      </TableCell>
    </TableRow>
  );

  const inviteRow = (i: PendingInvite) => (
    <TableRow key={i.id}>
      <TableHead scope="row" className="font-medium"><Muted>{t.pending}</Muted></TableHead>
      <TableCell><Badge>{t.roles[i.role]}</Badge></TableCell>
      <TableCell />
      <TableCell className="whitespace-nowrap"><Muted>{t.expires(formatDate(i.expiresAt))}</Muted></TableCell>
      <TableCell className="row-actions text-right">
        <Button size="icon-sm" variant="ghost" aria-label={t.cancelInvite} onClick={() => cancel.mutate(i.id)}>
          <Trash2 aria-hidden="true" />
        </Button>
      </TableCell>
    </TableRow>
  );

  return (
    <>
      <IssuerCard />
      <SectionCard
        title={t.title}
        description={t.description}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="email"
              inputMode="email"
              autoComplete="off"
              className="h-[34px] w-56 max-sm:w-full"
              aria-label={t.emailLabel}
              placeholder={t.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button size="sm" loading={invite.isPending} disabled={!people.data /* a list still loading would miss it */} onClick={() => invite.mutate('member')}>{t.inviteMember}</Button>
            <Button size="sm" variant="outline" disabled={invite.isPending || !people.data} onClick={() => invite.mutate('owner')}>{t.inviteOwner}</Button>
          </div>
        }
      >
        {people.isError ? (
          <ErrorState onRetry={() => void people.refetch()} />
        ) : !people.data ? (
          <TableSkeleton label={t.loading} />
        ) : (
          // Requests to answer first, then members, then the invites still open.
          <PagedRows
            rows={[
              ...(people.data.requests ?? [] /* an API not updated yet */).map((request) => ({ kind: 'request' as const, request })),
              ...people.data.members.map((member) => ({ kind: 'member' as const, member })),
              ...people.data.invites.map((invite) => ({ kind: 'invite' as const, invite })),
            ]}
          >
            {(pageRows) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t.columns.person}</TableHead>
                <TableHead scope="col">{t.columns.role}</TableHead>
                <TableHead scope="col">{t.columns.twoFactor}</TableHead>
                <TableHead scope="col">{t.columns.lastSignIn}</TableHead>
                <TableHead scope="col" className="row-actions-head"><span className="sr-only">{t.columns.actions}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((row) => {
                if (row.kind === 'request') return requestRow(row.request);
                if (row.kind === 'invite') return inviteRow(row.invite);
                const m = row.member;
                return (
                <TableRow key={m.id}>
                  <TableHead scope="row" className="font-medium">
                    {m.fullName || m.username}
                    <div className="break-all text-xs font-normal text-muted-foreground">{m.email ?? m.username}</div>
                  </TableHead>
                  <TableCell><Badge>{t.roles[m.role]}</Badge></TableCell>
                  <TableCell><Muted>{m.totpEnabled ? t.on : t.off}</Muted></TableCell>
                  <TableCell className="whitespace-nowrap"><Muted>{m.lastLoginAt ? formatDate(m.lastLoginAt) : t.never}</Muted></TableCell>
                  <TableCell className="row-actions text-right">
                    {m.id !== me?.id && (
                      <RowMenu
                        label={t.actionsFor(m.username)}
                        items={[
                          m.role === 'owner'
                            ? { label: t.makeMember, icon: <UserRound aria-hidden="true" />, onSelect: () => setRole.mutate({ id: m.id, role: 'member' }) }
                            : { label: t.makeOwner, icon: <ShieldCheck aria-hidden="true" />, onSelect: () => setRole.mutate({ id: m.id, role: 'owner' }) },
                          { label: t.remove, icon: <Trash2 aria-hidden="true" />, destructive: true, onSelect: () => setRemoving(m) },
                        ]}
                      />
                    )}
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
            )}
          </PagedRows>
        )}
      </SectionCard>
      <InviteLinkDialog invite={link} onClose={() => setLink(null)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && !remove.isPending && setRemoving(null)}
        title={t.removeTitle(removing?.username ?? '')}
        description={t.removeBody}
        confirmLabel={t.remove}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}
