import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { EVIDENCE_ALLOWED_MIME, EVIDENCE_MAX_BYTES } from '@security-report/shared';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { useToast } from '../../providers/toast.provider';
import { formatBytes } from '../../components/finding/format';

export const EVIDENCE_ACCEPT = Array.from(EVIDENCE_ALLOWED_MIME).join(',');
export const EVIDENCE_SIZE_LABEL = formatBytes(EVIDENCE_MAX_BYTES);

function errorText(e: unknown): string {
  return codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError);
}

/**
 * Evidence writes for one snapshot: upload, caption / phase change, delete.
 * Each is written straight away (not part of the editor's Save) and calls
 * `onChanged` so the snapshot is read again.
 */
export function useEvidence({
  roundId,
  findingId,
  snapshotId,
  onChanged,
}: {
  roundId: string;
  findingId: string;
  /** FindingSnapshot row id when the loader returned it. */
  snapshotId?: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const t = ui.finding.evidence.toast;
  const [uploadingName, setUploadingName] = useState<string | null>(null);

  // POST /snapshots/:id/evidence needs the snapshot row id. Older loader
  // responses carried only the (round, finding) pair, so fall back to
  // resolving it from the round's snapshot list.
  async function resolveSnapshotId(): Promise<string> {
    if (snapshotId) return snapshotId;
    const snaps = await api.get<Array<{ id: string; findingId: string }>>(`/rounds/${roundId}/listSnapshots`);
    const row = snaps.find((s) => s.findingId === findingId);
    if (!row) throw new ApiError('SNAPSHOT_NOT_FOUND', 404);
    return row.id;
  }

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const id = await resolveSnapshotId();
      let done = 0;
      const up = toast.upload(files[0].name, files[0].size);
      try {
        for (const file of files) {
          setUploadingName(file.name);
          if (file !== files[0]) up.next(file.name, file.size);
          const fd = new FormData();
          fd.append('file', file);
          fd.append('caption', file.name);
          // New uploads are tagged After; the tester can change it on the tile.
          fd.append('phase', 'after');
          await api.upload(`/snapshots/${id}/uploadEvidence`, fd, up.progress);
          done += 1;
        }
        up.done(t.uploaded, files.length === 1 ? files[0].name : undefined);
      } catch (e) {
        up.fail(t.uploadFailed, errorText(e));
      } finally {
        setUploadingName(null);
        if (done > 0) onChanged();
      }
    },
    // Only finding the snapshot can fail here; the upload reports itself.
    onError: (e) => toast.error(t.uploadFailed, errorText(e)),
  });

  /** Type and size are checked here first so a bad file never leaves the page. */
  function uploadFiles(files: File[]) {
    const ok: File[] = [];
    for (const file of files) {
      if (!EVIDENCE_ALLOWED_MIME.has(file.type)) {
        toast.error(t.uploadFailed, t.wrongType(file.name));
      } else if (file.size > EVIDENCE_MAX_BYTES) {
        toast.error(t.uploadFailed, t.tooLarge(file.name, EVIDENCE_SIZE_LABEL));
      } else {
        ok.push(file);
      }
    }
    if (ok.length) upload.mutate(ok);
  }

  const update = useMutation({
    mutationFn: (v: { id: string; caption?: string; phase?: 'before' | 'after' }) =>
      api.patch(`/evidence/updateEvidence/${v.id}`, { caption: v.caption, phase: v.phase }),
    onSuccess: onChanged,
    onError: (e) => toast.error(t.updateFailed, errorText(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/evidence/deleteEvidence/${id}`),
    onSuccess: () => {
      toast.success(t.removed);
      onChanged();
    },
    onError: (e) => toast.error(t.deleteFailed, errorText(e)),
  });

  return { uploadFiles, uploadingName, update, remove, refresh: onChanged };
}
