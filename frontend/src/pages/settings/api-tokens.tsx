import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { appOf, type AiApp } from '../../lib/ai-apps';
import { api } from '../../lib/api';
import { Plus } from '../../components/icons';
import { EmptyState, ErrorState } from '../../components/page';
import { ApiTokenDialog, ConnectAppDialog, CreateApiTokenDialog, type NewApiToken } from '../../components/settings/api-token-dialogs';
import { ConnectAppsCard } from '../../components/settings/connect-apps-card';
import { ApiTokenCards, type ApiToken } from '../../components/settings/api-token-cards';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { TableSkeleton } from '../../components/ui/misc';
import { PagedRows } from '../../components/ui/table-pager';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';

// API tokens: what an AI agent signs in with (MCP). Each person sees only their own.
const t = ui.settings.apiTokens;
const KEY = ['api-tokens'];

export function ApiTokensSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  // The AI app the new token is for: the dialogs show how to connect it.
  const [app, setApp] = useState<AiApp | null>(null);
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

  function create(forApp: AiApp | null) {
    setApp(forApp);
    setCreating(true);
  }

  return (
    <>
      <ConnectAppsCard onConnect={create} />

      <SectionCard
        title={t.title}
        description={t.description}
        action={
          <Button size="icon-sm" aria-label={t.create.open} onClick={() => create(null)}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        {tokens.isError ? (
          <ErrorState message={errorText(tokens.error)} onRetry={() => void tokens.refetch()} />
        ) : !tokens.data ? (
          <TableSkeleton rows={2} label={t.loading} />
        ) : tokens.data.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <PagedRows rows={tokens.data}>{(rows) => <ApiTokenCards tokens={rows} onRevoke={setRevoking} />}</PagedRows>
        )}
      </SectionCard>

      <CreateApiTokenDialog
        open={creating}
        app={app}
        onClose={() => setCreating(false)}
        onCreated={(token) => {
          setCreating(false);
          setMade(token);
          void qc.invalidateQueries({ queryKey: KEY });
        }}
      />
      {app && (
        <ConnectAppDialog
          app={app}
          made={made}
          older={(tokens.data ?? []).filter((k) => k.id !== made?.id && appOf(k.name) === app)}
          onRevoke={setRevoking}
          onClose={() => setMade(null)}
        />
      )}
      <ApiTokenDialog made={app ? null : made} onClose={() => setMade(null)} />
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
