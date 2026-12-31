import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api } from '../../lib/api';
import type { EvidenceRow } from '../../lib/types';
import { SectionCard } from '../../components/ui/card';
import { Alert } from '../../components/ui/alert';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { ErrorState } from '../../components/page';
import { Skeleton } from '../../components/ui/misc';
import { EvidenceTile } from '../../components/evidence-tile';
import { FileDrop } from '../../components/file-drop';
import { EvidenceViewer, type ViewerItem } from '../../components/finding/evidence-viewer';
import { RedactDialog } from '../../components/finding/redact-dialog';
import type { HistoryRow, RawSnapshot } from './types';
import { EVIDENCE_ACCEPT, EVIDENCE_SIZE_LABEL, type useEvidence } from './use-evidence';

/**
 * Evidence tab (L13c): this round's evidence (editable in a draft round),
 * then the evidence of earlier rounds, read-only. Earlier evidence stays
 * owned by its own locked round; the report prints it as Before.
 */
export function EvidenceTab({
  findingId,
  findingCode,
  roundLabel,
  evidence,
  earlierRounds,
  locked,
  ev,
}: {
  findingId: string;
  findingCode: string;
  roundLabel: string;
  evidence: EvidenceRow[];
  /** History rows of rounds before this one, oldest first. */
  earlierRounds: HistoryRow[];
  locked: boolean;
  ev: ReturnType<typeof useEvidence>;
}) {
  const t = ui.finding.evidence;
  const [viewing, setViewing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<EvidenceRow | null>(null);
  const [redacting, setRedacting] = useState<EvidenceRow | null>(null);

  const earlierQ = useQueries({
    queries: earlierRounds.map((h) => ({
      queryKey: ['snapshot-raw', h.round.id, findingId],
      queryFn: () => api.get<RawSnapshot>(`/rounds/${h.round.id}/getRoundFinding/${findingId}`),
    })),
  });
  const earlierLoading = earlierQ.some((q) => q.isLoading);
  const earlierFailed = earlierQ.filter((q) => q.isError);
  const earlier: ViewerItem[] = earlierRounds.flatMap((h, i) =>
    (earlierQ[i]?.data?.evidence ?? []).map((e) => ({
      evidence: e,
      roundLabel: h.round.label,
      phase: 'before' as const,
      editable: false,
    })),
  );

  const items: ViewerItem[] = [
    ...evidence.map((e) => ({ evidence: e, roundLabel, phase: e.phase, editable: !locked })),
    ...earlier,
  ];
  const viewIndex = viewing === null ? -1 : items.findIndex((it) => it.evidence.id === viewing);

  return (
    <>
      {(!locked || evidence.length > 0) && (
        <SectionCard title={t.title(roundLabel)} description={locked ? undefined : t.hint}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
            {evidence.map((e) => (
              <EvidenceTile
                key={e.id}
                evidence={e}
                roundLabel={roundLabel}
                editable={!locked}
                onView={() => setViewing(e.id)}
                onCaption={(caption) => ev.update.mutate({ id: e.id, caption })}
                onPhase={(phase) => ev.update.mutate({ id: e.id, phase })}
                onDelete={locked ? undefined : () => setDeleting(e)}
                onRedact={locked ? undefined : () => setRedacting(e)}
              />
            ))}
            {!locked && (
              <FileDrop
                accept={EVIDENCE_ACCEPT}
                typesLabel={ui.finding.fileDrop.types}
                sizeLabel={EVIDENCE_SIZE_LABEL}
                uploadingName={ev.uploadingName}
                onFiles={ev.uploadFiles}
              />
            )}
          </div>
        </SectionCard>
      )}

      {earlierFailed.length > 0 && <ErrorState onRetry={() => earlierFailed.forEach((q) => void q.refetch())} />}
      {earlierLoading && <Skeleton className="h-[220px] rounded-2xl" />}
      {earlier.length > 0 && (
        <SectionCard title={t.earlierTitle} description={t.earlierHint}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
            {earlier.map((it) => (
              <EvidenceTile
                key={it.evidence.id}
                evidence={it.evidence}
                roundLabel={it.roundLabel}
                phase="before"
                onView={() => setViewing(it.evidence.id)}
              />
            ))}
          </div>
        </SectionCard>
      )}

      {locked && evidence.length === 0 && earlier.length === 0 && !earlierLoading && earlierFailed.length === 0 && (
        <div className="text-[13px] text-muted-foreground">{t.empty}</div>
      )}

      {!locked && <Alert variant="warning" title={t.maskTitle}>{t.maskBody}</Alert>}

      <EvidenceViewer
        items={items}
        index={viewIndex >= 0 ? viewIndex : null}
        findingCode={findingCode}
        onIndex={(i) => setViewing(items[i]?.evidence.id ?? null)}
        onClose={() => setViewing(null)}
        onCaption={(id, caption) => ev.update.mutate({ id, caption })}
        onDelete={(e) => setDeleting(e)}
      />

      {redacting && (
        <RedactDialog
          evidence={redacting}
          open={!!redacting}
          onOpenChange={(o) => !o && setRedacting(null)}
          onSaved={ev.refresh}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t.deleteConfirmTitle}
        description={deleting ? t.deleteConfirmBody(deleting.caption) : undefined}
        confirmLabel={ui.common.actions.delete}
        cancelLabel={ui.common.actions.cancel}
        loading={ev.remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          const id = deleting.id;
          ev.remove.mutate(id, {
            onSettled: () => {
              setDeleting(null);
              setViewing((v) => (v === id ? null : v));
            },
          });
        }}
      />
    </>
  );
}
