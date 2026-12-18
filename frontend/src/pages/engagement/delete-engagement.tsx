import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { Engagement } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { useToast } from '../../providers/toast.provider';

/**
 * Danger zone on the Overview tab. Deleting an engagement is refused by the
 * server once any round is issued, so the button is disabled in that case.
 */
export function DeleteEngagementCard({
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
    <SectionCard title={t.title} description={t.description}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">{hasIssuedRound ? t.blocked : null}</div>
        <Button variant="destructive" disabled={hasIssuedRound} onClick={() => setOpen(true)}>
          <Trash2 aria-hidden="true" />
          {t.action}
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={(o) => !remove.isPending && setOpen(o)}
        title={t.confirmTitle(engagement.title)}
        description={t.confirmBody}
        confirmLabel={t.confirm}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        icon={<Trash2 aria-hidden="true" />}
        onConfirm={() => remove.mutate()}
      />
    </SectionCard>
  );
}
