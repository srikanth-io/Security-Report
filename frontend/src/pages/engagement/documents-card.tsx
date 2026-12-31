import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DOCUMENT_KINDS, DOCUMENT_MAX_BYTES, DOCUMENT_TYPES, type DocumentKind } from '@security-report/shared';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { useToast } from '../../providers/toast.provider';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { TablePager, usePaged } from '../../components/ui/table-pager';
import { EmptyState, ErrorState } from '../../components/page';
import { RowMenu } from '../../components/engagement/row-menu';
import { Download, Trash2, Upload } from '../../components/icons';
import { formatBytes } from '../../components/finding/format';
import { authorizationsKey, type EngagementDocument } from './authorization';
import { formatDate } from './format';

const ACCEPT = Object.keys(DOCUMENT_TYPES).map((ext) => `.${ext}`).join(',');
const extensionOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

export const documentsKey = (engagementId: string) => ['engagement-documents', engagementId];

/** Starts the browser's own download; the API always answers with an attachment. */
export function downloadDocument(engagementId: string, id: string) {
  const a = document.createElement('a');
  a.href = `/api/engagements/${engagementId}/getDocumentFile/${id}`;
  a.download = '';
  a.click();
}

/** Files received for the engagement. They are kept for the tester and never printed. */
export function DocumentsCard({ engagementId }: { engagementId: string }) {
  const t = ui.engagement.workspace.documents;
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocumentKind>('authorization');
  const [pendingDelete, setPendingDelete] = useState<EngagementDocument | null>(null);

  const q = useQuery({
    queryKey: documentsKey(engagementId),
    queryFn: () => api.get<EngagementDocument[]>(`/engagements/${engagementId}/listDocuments`),
  });
  const { pageRows, pager } = usePaged(q.data ?? []);

  const errorText = (e: unknown) => codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: documentsKey(engagementId) });
    qc.invalidateQueries({ queryKey: authorizationsKey(engagementId) });
  };

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const up = toast.upload(files[0]!.name, files[0]!.size);
      let done = 0;
      try {
        for (const file of files) {
          if (done > 0) up.next(file.name, file.size);
          const form = new FormData();
          form.append('kind', kind);
          form.append('file', file);
          await api.upload(`/engagements/${engagementId}/uploadDocument`, form, up.progress);
          done += 1;
        }
        up.done(t.uploaded, files.length === 1 ? files[0]!.name : undefined);
      } catch (e) {
        up.fail(t.uploadFailed, errorText(e));
      } finally {
        if (done > 0) refresh();
      }
    },
  });

  /** Checked here first so a file the API refuses never leaves the page. */
  function pick(files: File[]) {
    const ok = files.filter((file) => {
      const problem = !Object.hasOwn(DOCUMENT_TYPES, extensionOf(file.name))
        ? t.wrongType(file.name)
        : file.size > DOCUMENT_MAX_BYTES
          ? t.tooLarge(file.name, formatBytes(DOCUMENT_MAX_BYTES))
          : null;
      if (problem) toast.error(t.uploadFailed, problem);
      return !problem;
    });
    if (ok.length) upload.mutate(ok);
  }

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/engagements/${engagementId}/deleteDocument/${id}`),
    onSuccess: () => {
      refresh();
      toast.success(t.removed);
    },
    onError: (e) => toast.error(t.removeFailed, errorText(e)),
    onSettled: () => setPendingDelete(null),
  });

  return (
    <SectionCard
      title={t.title}
      description={t.description}
      action={
        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select aria-label={t.uploadAs} value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
              {DOCUMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t.kinds[k]}
                </option>
              ))}
            </Select>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={ACCEPT}
            data-testid="document-input"
            onChange={(e) => {
              pick(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <Button variant="outline" size="icon" aria-label={t.upload} loading={upload.isPending} onClick={() => input.current?.click()}>
            <Upload aria-hidden="true" />
          </Button>
        </div>
      }
    >
      {q.isLoading && <TableSkeleton label={t.loading} />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t.empty} />}
      {!!q.data?.length && (
        <>
          <Table style={{ minWidth: 640 }}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t.name}</TableHead>
                <TableHead scope="col" className="w-40">{t.kind}</TableHead>
                <TableHead scope="col" className="w-28">{t.size}</TableHead>
                <TableHead scope="col" className="w-36">{t.added}</TableHead>
                <TableHead scope="col" className="row-actions-head w-12">
                  <span className="sr-only">{ui.engagement.inlineList.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((d) => (
                <TableRow key={d.id}>
                  <TableHead scope="row">{d.name}</TableHead>
                  <TableCell>{t.kinds[d.kind as DocumentKind] ?? d.kind}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatBytes(d.size)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(d.createdAt)}</TableCell>
                  <TableCell className="row-actions whitespace-nowrap text-right">
                    <RowMenu
                      label={ui.common.actions.rowActions}
                      items={[
                        { label: t.download, icon: <Download aria-hidden="true" />, onSelect: () => downloadDocument(engagementId, d.id) },
                        { label: t.remove, icon: <Trash2 aria-hidden="true" />, destructive: true, onSelect: () => setPendingDelete(d) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePager {...pager} className="mt-3" />
        </>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t.confirmTitle(pendingDelete?.name ?? '')}
        description={t.confirmBody}
        confirmLabel={t.remove}
        cancelLabel={ui.engagement.inlineList.cancel}
        loading={remove.isPending}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
      />
    </SectionCard>
  );
}
