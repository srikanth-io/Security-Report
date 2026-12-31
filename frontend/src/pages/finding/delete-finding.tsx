import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from '../../components/icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { useToast } from '../../providers/toast.provider';
import type { FindingDetail } from './types';

type Props = {
  finding: FindingDetail;
  engagementId: string;
  /** Where to go once it is gone. */
  backTo: string;
  /** Lets the editor drop its kept draft. */
  onDeleted: () => void;
};

/** Shown only for a finding that is in no issued round: the API refuses the others. */
export function DeleteFindingButton({ finding, engagementId, backTo, onDeleted }: Props) {
  const t = ui.finding.deleteFinding;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const remove = useMutation({
    mutationFn: () => api.del<{ ok: boolean }>(`/findings/deleteFinding/${finding.id}`),
    onSuccess: () => {
      onDeleted();
      for (const key of ['findings', 'matrix', 'test-cases', 'rounds']) qc.invalidateQueries({ queryKey: [key, engagementId] });
      for (const key of ['snapshots', 'engagements']) qc.invalidateQueries({ queryKey: [key] });
      toast.success(t.deleted(finding.code));
      navigate(backTo, { replace: true });
    },
    onError: (e) => {
      setOpen(false);
      toast.error(t.failed, codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError));
    },
  });

  return (
    <>
      <Button size="icon-sm" variant="outline" aria-label={t.action} onClick={() => setOpen(true)}>
        <Trash2 className="text-destructive" aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(o) => !remove.isPending && setOpen(o)}
        title={t.confirmTitle(finding.code)}
        description={t.confirmBody(finding.title, finding.children.length)}
        confirmLabel={t.action}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        icon={<Trash2 aria-hidden="true" />}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
