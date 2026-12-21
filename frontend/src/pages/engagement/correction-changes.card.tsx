// Correction rounds: what this version changed against the round it corrects.
// The list is derived by the API on every read; the tester adds a one-line
// note per finding, which prints in the report's "Changes in this version".
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { Round } from '../../lib/types';
import { useToast } from '../../providers/toast.provider';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/misc';
import { Mono, Muted } from '../../components/page';

const t = ui.engagement.correctionChanges;

type Changes = {
  sourceLabel: string;
  findings: Array<{ findingId: string; code: string; title: string; fields: string[]; changeNote: string | null }>;
  narrative: string[];
  roadmapChanged: boolean;
} | null;

export function CorrectionChangesCard({ engagementId, round }: { engagementId: string; round: Round }) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['correction-changes', round.id];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Changes>(`/rounds/${round.id}/getCorrectionChanges`) });
  const locked = round.status === 'issued';
  const names = (keys: string[]) => keys.map((k) => t.fields[k] ?? k).join(', ');

  const save = async (findingId: string, note: string) => {
    try {
      const next = await api.put<Changes>(`/rounds/${round.id}/setChangeNote/${findingId}`, { note });
      qc.setQueryData(key, next);
      toast.success(t.saved);
    } catch (e) {
      toast.error(codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError));
    }
  };

  if (q.isLoading) return <Skeleton className="h-[160px] rounded-[18px]" />;
  const c = q.data;
  if (!c) return null;
  const reportLevel = [...c.narrative, ...(c.roadmapChanged ? ['roadmap'] : [])];

  return (
    <SectionCard title={t.title(round.label)} description={t.description(c.sourceLabel)}>
      {c.findings.length === 0 && reportLevel.length === 0 ? (
        <Muted>{t.empty}</Muted>
      ) : (
        <ul className="m-stagger m-0 flex list-none flex-col gap-2 p-0">
          {reportLevel.length > 0 && (
            <li className="rounded-xl border border-input p-3 text-sm">
              <span className="font-medium">{t.reportText}</span>
              <Muted className="block text-[13px]">{names(reportLevel)}</Muted>
            </li>
          )}
          {c.findings.map((f) => (
            <li key={f.findingId} className="flex flex-col gap-2 rounded-xl border border-input p-3 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <Link to={`/engagements/${engagementId}/rounds/${round.id}/findings/${f.findingId}`} className="font-mono text-[13px] font-medium">
                  {f.code}
                </Link>
                <span className="font-medium">{f.title}</span>
              </div>
              <Muted className="text-[13px]">{f.fields.length ? t.changed(names(f.fields)) : t.noTextChange}</Muted>
              <Input
                key={f.changeNote ?? ''}
                aria-label={t.noteLabel(f.code)}
                placeholder={t.notePlaceholder}
                defaultValue={f.changeNote ?? ''}
                disabled={locked}
                maxLength={400}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v !== (f.changeNote ?? '')) void save(f.findingId, v);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <Muted className="mt-3 block text-[13px]">
        {t.hint} <Mono>{c.sourceLabel}</Mono>
      </Muted>
    </SectionCard>
  );
}
