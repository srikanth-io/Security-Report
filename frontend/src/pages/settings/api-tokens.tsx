import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { KeyRound, Link2, Plus, Trash2 } from '../../components/icons';
import { EmptyState, ErrorState, Muted } from '../../components/page';
import { ApiTokenDialog, ConnectClaudeDialog, CreateApiTokenDialog, type NewApiToken, type TokenScope } from '../../components/settings/api-token-dialogs';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { TableSkeleton } from '../../components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { PagedRows } from '../../components/ui/table-pager';
import { useToast } from '../../providers/toast.provider';
import { errorText, formatDate, formatDateTime } from './util';

// API tokens: what an AI agent signs in with (MCP). Each person sees only their own.
const t = ui.settings.apiTokens;
const KEY = ['api-tokens'];

type ApiToken = { id: string; name: string; scope: TokenScope; createdAt: string; expiresAt: string; lastUsedAt: string | null };

export function ApiTokensSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  // The new token is for Claude, so the dialogs show how to connect it.
  const [claude, setClaude] = useState(false);
  const [made, setMade] = useState<NewApiToken | null>(null);
  const [revoking, setRevoking] = useState<ApiToken | null>(null);

  const tokens = useQuery({ queryKey: KEY, queryFn: () => api.get<ApiToken[]>('/auth/listApiTokens') });
  const revoke = useMutation({
    mutationFn: (id: string) => api.del(`/auth/revokeApiToken/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY });
      toast.success(t.revoked);
    },
    onError: (e) => void toast.error(t.revokeFailed, errorText(e)),
    onSettled: () => setRevoking(null),
  });

  function create(forClaude: boolean) {
    setClaude(forClaude);
    setCreating(true);
  }

  return (
    <>
      <SectionCard title={ui.settings.claude.title} description={ui.settings.claude.description}>
        <Button onClick={() => create(true)}>
          <Link2 aria-hidden="true" />
          {ui.settings.claude.connect}
        </Button>
      </SectionCard>

      <SectionCard
        title={t.title}
        description={t.description}
        action={
          <Button size="icon-sm" aria-label={t.create.open} onClick={() => create(false)}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        {tokens.isError ? (
          <ErrorState message={errorText(tokens.error)} onRetry={() => void tokens.refetch()} />
        ) : !tokens.data ? (
          <TableSkeleton rows={2} label={t.loading} />
        ) : tokens.data.length === 0 ? (
          <EmptyState icon={<KeyRound aria-hidden="true" />} title={t.empty} />
        ) : (
          <PagedRows rows={tokens.data}>
            {(rows) => (
              <Table style={{ minWidth: 600 }}>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{t.columns.name}</TableHead>
                    <TableHead scope="col">{t.columns.scope}</TableHead>
                    <TableHead scope="col">{t.columns.created}</TableHead>
                    <TableHead scope="col">{t.columns.expires}</TableHead>
                    <TableHead scope="col">{t.columns.lastUsed}</TableHead>
                    <TableHead scope="col" className="row-actions-head">
                      <span className="sr-only">{t.columns.actions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((k) => (
                    <TableRow key={k.id}>
                      <TableHead scope="row">{k.name}</TableHead>
                      <TableCell>
                        <Badge>{t.scopes[k.scope]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Muted>{formatDate(k.createdAt)}</Muted>
                      </TableCell>
                      <TableCell>
                        {new Date(k.expiresAt) <= new Date() ? <Badge tone="high">{t.expired}</Badge> : <Muted>{formatDate(k.expiresAt)}</Muted>}
                      </TableCell>
                      <TableCell>
                        <Muted>{k.lastUsedAt ? formatDateTime(k.lastUsedAt) : t.never}</Muted>
                      </TableCell>
                      <TableCell className="row-actions text-right">
                        <Button variant="destructive" size="icon-sm" aria-label={t.revokeLabel(k.name)} label={t.revoke} onClick={() => setRevoking(k)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </PagedRows>
        )}
      </SectionCard>

      <CreateApiTokenDialog
        open={creating}
        claude={claude}
        onClose={() => setCreating(false)}
        onCreated={(token) => {
          setCreating(false);
          setMade(token);
          void qc.invalidateQueries({ queryKey: KEY });
        }}
      />
      <ConnectClaudeDialog made={claude ? made : null} onClose={() => setMade(null)} />
      <ApiTokenDialog made={claude ? null : made} onClose={() => setMade(null)} />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && !revoke.isPending && setRevoking(null)}
        title={t.revokeTitle(revoking?.name ?? '')}
        description={t.revokeBody}
        confirmLabel={t.revoke}
        cancelLabel={ui.common.actions.cancel}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
      />
    </>
  );
}
