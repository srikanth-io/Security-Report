import { useKeptDraft } from '../../lib/kept-draft';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { REPORT_TEXT_KEYS, type ReportTextKey } from '@security-report/shared';
import { ui } from '@security-report/content';
import { Check, Undo2 } from '../../components/icons';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/misc';
import { Textarea } from '../../components/ui/textarea';
import { ErrorState, Field } from '../../components/page';
import { useToast } from '../../providers/toast.provider';

const t = ui.settings.reportText;

type Texts = Record<ReportTextKey, string>;
type ReportText = { text: Texts; defaults: Texts; limits: Record<ReportTextKey, number> };

/** Settings → Report text: the company's own standard wording; empty prints the built-in one. */
export function ReportTextSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['reportText'], queryFn: () => api.get<ReportText>('/reportText/getReportText') });
  const [draft, setDraft] = useState<Texts | null>(null);

  // Filled once: a background refetch must not replace text that is being typed.
  useEffect(() => {
    if (q.data) setDraft((d) => d ?? q.data.text);
  }, [q.data]);

  const kept = useKeptDraft({ key: 'report-text', ready: !!draft, value: draft, restore: setDraft });

  const save = useMutation({
    mutationFn: (text: Texts) => api.put<ReportText>('/reportText/updateReportText', text),
    onSuccess: (saved) => {
      qc.setQueryData(['reportText'], saved);
      setDraft(saved.text);
      kept.saved(saved.text);
      toast.success(t.saved, t.savedBody);
    },
    onError: (e) => toast.error(t.failed, codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError)),
  });

  const dirty = !!draft && !!q.data && REPORT_TEXT_KEYS.some((k) => draft[k] !== q.data.text[k]);

  return (
    <SectionCard
      title={t.title}
      description={t.description}
      action={
        draft && (
          <div className="flex items-center gap-3">
            {dirty && <span className="text-xs text-muted-foreground">{t.unsaved}</span>}
            <Button size="icon-sm" aria-label={t.save} disabled={!dirty} loading={save.isPending} onClick={() => save.mutate(draft)}>
              <Check aria-hidden="true" />
            </Button>
          </div>
        )
      }
    >
      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : !draft || !q.data ? (
        <div role="status" aria-label={t.loading} className="flex flex-col gap-4">
          {REPORT_TEXT_KEYS.map((k) => (
            <Skeleton key={k} className="h-[104px] rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {REPORT_TEXT_KEYS.map((k) => {
            const f = t.fields[k];
            const builtIn = q.data.defaults[k];
            return (
              <Field key={k} label={f.label} htmlFor={`report-text-${k}`} hint={f.hint}>
                <Textarea
                  id={`report-text-${k}`}
                  rows={3}
                  className="[field-sizing:content]"
                  maxLength={q.data.limits[k]}
                  placeholder={builtIn || t.noBuiltIn}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                />
                {draft[k] !== '' && (
                  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span className="tabular-nums">{t.count(draft[k].length, q.data.limits[k])}</span>
                    <Button variant="ghost" size="icon-sm" aria-label={t.reset(f.label)} label={t.resetShort} onClick={() => setDraft({ ...draft, [k]: '' })}>
                      <Undo2 aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </Field>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
