import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { Pencil, Plus } from '../icons';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { FindingListItem } from '../../lib/types';
import type { FindingDetail, LinkedFinding } from '../../pages/finding/types';
import { AddFindingDialog } from '../../pages/engagement/finding-dialogs';
import { useToast } from '../../providers/toast.provider';
import { Muted } from '../page';
import { Button } from '../ui/button';
import { SectionCard } from '../ui/card';
import { FindingPicker } from './finding-picker';

const t = ui.finding.links;
const MAX_RELATED = 20;

/**
 * How this finding connects to others: its parent or sub-findings, and the
 * related ones. Links are saved straight away, apart from the editor's Save.
 * Read-only, a card with nothing in it is left out.
 */
export function LinkedFindingsCard({
  engagementId,
  roundId,
  finding,
  locked,
}: {
  engagementId: string;
  roundId: string;
  finding: FindingDetail;
  locked: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  /** The ticked findings while the picker is open. */
  const [picked, setPicked] = useState<string[] | null>(null);

  const all = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
    enabled: !locked,
  });

  const save = useMutation({
    mutationFn: (findingIds: string[]) => api.put(`/findings/setRelatedFindings/${finding.id}`, { findingIds }),
    onSuccess: () => {
      // The other side shows the link too.
      qc.invalidateQueries({ queryKey: ['finding'] });
      toast.success(t.saved);
    },
    onError: (e) => toast.error(t.failed, codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError)),
  });

  function closePicker() {
    const next = picked ?? [];
    setPicked(null);
    const was = finding.related.map((f) => f.id);
    if (next.length !== was.length || next.some((id) => !was.includes(id))) save.mutate(next);
  }

  const list = (items: LinkedFinding[]) => (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((f) => (
        <li key={f.id}>
          <Link to={`/engagements/${engagementId}/rounds/${roundId}/findings/${f.id}`} className="inline-flex gap-2 py-1 text-[13px]">
            <span className="shrink-0 whitespace-nowrap font-mono">{f.code}</span>
            <span className="min-w-0">{f.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  // An API from before linked findings were added sends neither list.
  if (!finding.children || !finding.related) return null;

  const showChildren = finding.children.length > 0 || (!locked && !finding.parent);
  const showRelated = finding.related.length > 0 || !locked;
  if (!finding.parent && !showChildren && !showRelated) return null;

  return (
    <SectionCard title={t.title} description={t.description}>
      <div className="flex min-w-0 flex-col gap-4">
        {finding.parent && (
          <section aria-label={t.parent} className="flex flex-col gap-1">
            <h3 className="m-0 text-[13px] font-medium">{t.parent}</h3>
            {list([finding.parent])}
          </section>
        )}
        {showChildren && (
          <section aria-label={t.children} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="m-0 text-[13px] font-medium">{t.children}</h3>
              {!locked && (
                <Button variant="outline" size="icon-sm" aria-label={t.addChild} onClick={() => setAdding(true)}>
                  <Plus aria-hidden="true" />
                </Button>
              )}
            </div>
            {finding.children.length > 0 ? list(finding.children) : <Muted>{t.childrenEmpty}</Muted>}
          </section>
        )}
        {showRelated && (
          <section aria-label={t.related} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="m-0 text-[13px] font-medium">{t.related}</h3>
              {!locked && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t.editRelated}
                  disabled={!all.data}
                  loading={save.isPending}
                  onClick={() => setPicked(finding.related.map((f) => f.id))}
                >
                  <Pencil aria-hidden="true" />
                </Button>
              )}
            </div>
            {finding.related.length > 0 ? list(finding.related) : <Muted>{t.relatedEmpty}</Muted>}
          </section>
        )}
      </div>

      <FindingPicker
        open={picked !== null}
        title={t.pickerTitle}
        findings={(all.data ?? []).filter((f) => f.id !== finding.id)}
        selected={picked ?? []}
        onToggle={(id) => {
          const now = picked ?? [];
          if (now.includes(id)) setPicked(now.filter((x) => x !== id));
          else if (now.length >= MAX_RELATED) toast.error(t.tooMany(MAX_RELATED));
          else setPicked([...now, id]);
        }}
        onClose={closePicker}
      />
      <AddFindingDialog open={adding} engagementId={engagementId} roundId={roundId} parent={finding} onClose={() => setAdding(false)} />
    </SectionCard>
  );
}
