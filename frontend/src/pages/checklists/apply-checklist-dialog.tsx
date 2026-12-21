import { Pencil, X, Check } from '../../components/icons';
// Apply a checklist template to an engagement's coverage. Shows how many test
// cases would be added (server-side preview), then writes them in one call.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { reconApi } from '../../lib/recon';
import { useToast } from '../../providers/toast.provider';
import { Button } from '../../components/ui/button';
import { Select } from '../../components/ui/select';
import { Checkbox } from '../../components/ui/checkbox';
import { Skeleton } from '../../components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Field, Muted } from '../../components/page';

const t = ui.recon.checklists.apply;

type Preview = { create: number; skipped: number; sample: Array<{ code: string; title: string }> };

export function ApplyChecklistDialog({
  engagementId,
  open,
  onOpenChange,
}: {
  engagementId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const listQ = useQuery({ queryKey: ['checklists'], queryFn: reconApi.checklists, enabled: open });
  const [templateId, setTemplateId] = useState('');
  const [perItem, setPerItem] = useState(true);
  const chosen = templateId || listQ.data?.[0]?.id || '';

  useEffect(() => {
    if (!open) setTemplateId('');
  }, [open]);

  const previewQ = useQuery({
    queryKey: ['checklist-preview', engagementId, chosen, perItem],
    queryFn: () => api.post<Preview>(`/engagements/${engagementId}/previewChecklist`, { templateId: chosen, perItem }, { quiet: true }),
    enabled: open && !!chosen,
  });

  const apply = useMutation({
    mutationFn: () =>
      api.post<{ created: number; skipped: number }>(`/engagements/${engagementId}/applyChecklist`, { templateId: chosen, perItem }),
    onSuccess: (res) => {
      toast.success(t.done(res.created));
      qc.invalidateQueries({ queryKey: ['test-cases', engagementId] });
      qc.invalidateQueries({ queryKey: ['checklist-preview', engagementId] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(codeToText(e instanceof ApiError ? e.code : null)),
  });

  const p = previewQ.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label={t.template} htmlFor="apply-template">
            {listQ.isLoading ? (
              <Skeleton className="h-10 rounded-xl" />
            ) : (
              <Select id="apply-template" value={chosen} onChange={(e) => setTemplateId(e.target.value)}>
                {(listQ.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {`${c.name} · ${ui.recon.checklists.items(c.itemCount)}`}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Checkbox checked={perItem} onChange={(e) => setPerItem(e.target.checked)} label={t.perItem} />
          <div className="min-h-[72px] rounded-xl bg-muted p-3 text-sm" aria-live="polite">
            {previewQ.isLoading || !p ? (
              <Skeleton className="h-4 w-56" />
            ) : p.create === 0 ? (
              <Muted>{t.nothing}</Muted>
            ) : (
              <>
                <p className="m-0 font-medium">{t.preview(p.create, p.skipped)}</p>
                <ul className="m-0 mt-2 list-none p-0 text-[13px] text-muted-foreground">
                  {p.sample.map((s) => (
                    <li key={s.code} className="truncate">
                      <span className="font-mono">{s.code}</span> · {s.title}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <DialogFooter className="sm:justify-between">
          <Button size="icon" aria-label={t.manage} asChild variant="ghost">
            <Link to="/checklists" className="no-underline">
              <Pencil aria-hidden="true" />
            </Link>
          </Button>
          <div className="flex gap-2">
            <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={() => onOpenChange(false)}>
              <X aria-hidden="true" />
            </Button>
            <Button size="icon" aria-label={t.submit} onClick={() => apply.mutate()} disabled={!p || p.create === 0 || apply.isPending}>
              <Check aria-hidden="true" />
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
