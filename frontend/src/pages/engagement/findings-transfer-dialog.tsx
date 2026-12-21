import { ListChecks, X, Check } from '../../components/icons';
// Findings import from a bundle exported by this app (another engagement or
// another install). Every finding lands as Potential in this draft round with
// a new code; evidence never travels in a bundle.
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { cn, codeToText } from '../../lib/utils';
import { useToast } from '../../providers/toast.provider';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { FileDrop } from '../../components/file-drop';
import { Mono, Muted } from '../../components/page';

const t = ui.engagement.findingsTransfer;
const BATCH_BYTES = 400_000;

type BundleFinding = { code?: string; title: string; cvssVector?: string; owaspTop10?: string; [k: string]: unknown };
type Bundle = { format: string; version: number; source?: string; exportedAt?: string; findings: BundleFinding[] };

function batches<T>(list: T[]) {
  const out: T[][] = [];
  let cur: T[] = [];
  let size = 0;
  for (const x of list) {
    const n = JSON.stringify(x).length;
    if (cur.length && (size + n > BATCH_BYTES || cur.length >= 300)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(x);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export function FindingsImportDialog({
  open,
  onOpenChange,
  engagementId,
  roundId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  engagementId: string;
  roundId: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [kept, setKept] = useState<Set<number>>(new Set());
  const [skipExisting, setSkipExisting] = useState(true);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setBundle(null);
    setInvalid(false);
    setKept(new Set());
  };

  const read = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const b = JSON.parse(await f.text()) as Bundle;
      if (b?.format !== 'vapt-findings' || !Array.isArray(b.findings) || !b.findings.length) throw new Error('bad');
      setBundle(b);
      setInvalid(false);
      setKept(new Set(b.findings.map((_, i) => i)));
    } catch {
      setBundle(null);
      setInvalid(true);
    }
  };

  const chosen = useMemo(() => (bundle?.findings ?? []).filter((_, i) => kept.has(i)), [bundle, kept]);

  const run = async () => {
    setBusy(true);
    let created = 0;
    let skipped = 0;
    try {
      for (const b of batches(chosen)) {
        const res = await api.post<{ created: unknown[]; skipped: number }>(`/rounds/${roundId}/importFindings`, { findings: b, skipExisting });
        created += res.created.length;
        skipped += res.skipped;
      }
      toast.success(t.done(created, skipped));
      onOpenChange(false);
      reset();
    } catch (e) {
      toast.error(t.failed(created), codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError));
    } finally {
      setBusy(false);
      if (created) qc.invalidateQueries({ queryKey: ['findings', engagementId] });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{t.importTitle}</DialogTitle>
          <DialogDescription>{t.importDescription}</DialogDescription>
        </DialogHeader>
        {!bundle ? (
          <div className="flex flex-col gap-3">
            <FileDrop onFiles={read} accept=".json,application/json" typesLabel="JSON" sizeLabel="20 MB" multiple={false} paste={false} size="sm" />
            {invalid && <span className="text-sm text-sev-critical">{t.invalid}</span>}
          </div>
        ) : (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="font-medium">{t.selected(chosen.length, bundle.findings.length)}</span>
              {bundle.source && <Muted>{t.from(bundle.source)}</Muted>}
              <div className="flex-1" />
              <Button aria-label={ui.engagement.scanImport.selectAll} variant="ghost" size="icon-sm" onClick={() => setKept(new Set(bundle.findings.map((_, i) => i)))}>
                <ListChecks aria-hidden="true" />
              </Button>
              <Button aria-label={ui.engagement.scanImport.selectNone} variant="ghost" size="icon-sm" onClick={() => setKept(new Set())}>
                <X aria-hidden="true" />
              </Button>
            </div>
            <ul className="m-stagger m-0 flex max-h-[46vh] list-none flex-col gap-1.5 overflow-y-auto p-0 pr-1">
              {bundle.findings.map((f, i) => (
                <li key={i} className={cn('flex items-center gap-3 rounded-lg border border-input px-3 py-2', !kept.has(i) && 'opacity-60')}>
                  <Checkbox
                    hideLabel
                    label={ui.engagement.scanImport.keep(f.title)}
                    checked={kept.has(i)}
                    onChange={() =>
                      setKept((s) => {
                        const n = new Set(s);
                        if (n.has(i)) n.delete(i);
                        else n.add(i);
                        return n;
                      })
                    }
                  />
                  {f.code && <Mono className="text-[12px] text-muted-foreground">{f.code}</Mono>}
                  <span className="min-w-0 flex-1 truncate text-sm">{f.title}</span>
                </li>
              ))}
            </ul>
            <Checkbox label={t.skipExisting} checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} />
            <Muted className="text-[13px]">{t.note}</Muted>
          </div>
        )}
        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            <X aria-hidden="true" />
          </Button>
          {bundle && (
            <Button size="icon" aria-label={t.submit(chosen.length)} onClick={run} disabled={!chosen.length || busy}>
              <Check aria-hidden="true" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
