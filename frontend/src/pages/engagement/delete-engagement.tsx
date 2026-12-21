import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from '../../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { Engagement } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { useToast } from '../../providers/toast.provider';

/**
 * Delete engagement: a destructive icon button in the engagement header, shown
 * on the Overview tab only, before the round selector. Every engagement can be
 * deleted (user decision 2026-12-21), issued rounds included; with an issued
 * round the confirmation says that the issued reports and their PDFs go too.
 */
export function DeleteEngagementButton({
  engagement,
  hasIssuedRound,
}: {
  engagement: Engagement;
  hasIssuedRound: boolean;
}) {
  const t = ui.engagement.overview.deleteCard;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const remove = useMutation({
    mutationFn: () => api.del<{ ok: boolean }>(`/engagements/deleteEngagement/${engagement.id}`),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['engagement', engagement.id] });
      qc.removeQueries({ queryKey: ['rounds', engagement.id] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      toast.success(t.deleted(engagement.title));
      navigate('/');
    },
    onError: (e) => {
      setOpen(false);
      toast.error(t.failed, codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError));
    },
  });

  return (
    <>
      <Button size="icon" aria-label={t.action} variant="outline" className="shrink-0 text-sev-critical hover:text-sev-critical" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(o) => !remove.isPending && setOpen(o)}
        title={t.confirmTitle(engagement.title)}
        description={hasIssuedRound ? t.confirmBodyIssued : t.confirmBody}
        confirmLabel={t.confirm}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        icon={<Trash2 aria-hidden="true" />}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
