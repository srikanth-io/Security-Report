// Evidence redaction editor. Drag boxes over secrets (tokens, passwords,
// personal data) on a screenshot; Save burns them into a new image and the
// API wipes the unredacted file. Black boxes are the default: pixelation of
// text can be partly reversed, so it uses large blocks and is a second choice.
import { useCallback, useEffect, useRef, useState } from 'react';
import { EVIDENCE_MAX_BYTES } from '@vapt/shared';
import { Eraser, Grid3x3, RectangleHorizontal, Undo2, Check, X } from '../icons';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { cn, codeToText } from '../../lib/utils';
import { useToast } from '../../providers/toast.provider';
import type { EvidenceRow } from '../../lib/types';
import { Button } from '../ui/button';
import { Tooltip } from '../ui/tooltip';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group';
import { ConfirmDialog } from '../ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Skeleton } from '../ui/misc';
import { evidenceFileUrl } from '../evidence-tile';

type Mode = 'box' | 'pixelate';
type Region = { x: number; y: number; w: number; h: number; mode: Mode };

const PIXEL = 18; // block size in image pixels; large so text is not recoverable

/** Draws the image with every region applied, at the image's own size. */
function paint(ctx: CanvasRenderingContext2D, img: ImageBitmap, regions: Region[]) {
  ctx.drawImage(img, 0, 0);
  for (const r of regions) {
    const x = Math.max(0, Math.round(r.x));
    const y = Math.max(0, Math.round(r.y));
    const w = Math.min(img.width - x, Math.round(r.w));
    const h = Math.min(img.height - y, Math.round(r.h));
    if (w <= 0 || h <= 0) continue;
    if (r.mode === 'box') {
      ctx.fillStyle = '#000';
      ctx.fillRect(x, y, w, h);
      continue;
    }
    // Pixelate: average each block from the ORIGINAL pixels, then fill it.
    const data = ctx.getImageData(x, y, w, h);
    const d = data.data;
    for (let by = 0; by < h; by += PIXEL) {
      for (let bx = 0; bx < w; bx += PIXEL) {
        let rr = 0, gg = 0, bb = 0, n = 0;
        const bw = Math.min(PIXEL, w - bx);
        const bh = Math.min(PIXEL, h - by);
        for (let yy = 0; yy < bh; yy++) {
          for (let xx = 0; xx < bw; xx++) {
            const i = ((by + yy) * w + (bx + xx)) * 4;
            rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++;
          }
        }
        ctx.fillStyle = `rgb(${Math.round(rr / n)},${Math.round(gg / n)},${Math.round(bb / n)})`;
        ctx.fillRect(x + bx, y + by, bw, bh);
      }
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export function RedactDialog({
  evidence,
  open,
  onOpenChange,
  onSaved,
}: {
  evidence: Pick<EvidenceRow, 'id' | 'caption' | 'sha256'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = ui.finding.evidence.redact;
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [failed, setFailed] = useState(false);
  const [regions, setRegions] = useState<Region[]>([]);
  const [draft, setDraft] = useState<Region | null>(null);
  const [mode, setMode] = useState<Mode>('box');
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  // Load the stored file through the authenticated endpoint.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setImg(null);
    setFailed(false);
    setRegions([]);
    fetch(evidenceFileUrl(evidence.id, evidence.sha256), { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => createImageBitmap(b))
      .then((bmp) => !cancelled && setImg(bmp))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [open, evidence.id, evidence.sha256]);

  // Repaint on every change; the draft box shows as an outline only.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    paint(ctx, img, regions);
    if (draft) {
      ctx.save();
      ctx.lineWidth = Math.max(2, img.width / 400);
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#ff2d55';
      ctx.fillStyle = 'rgba(255,45,85,0.18)';
      ctx.fillRect(draft.x, draft.y, draft.w, draft.h);
      ctx.strokeRect(draft.x, draft.y, draft.w, draft.h);
      ctx.restore();
    }
  }, [img, regions, draft]);

  const toImage = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  }, []);

  const norm = (a: { x: number; y: number }, b: { x: number; y: number }): Region => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
    mode,
  });

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = toImage(e);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (start.current) setDraft(norm(start.current, toImage(e)));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!start.current) return;
    const r = norm(start.current, toImage(e));
    start.current = null;
    setDraft(null);
    if (r.w >= 4 && r.h >= 4) setRegions((list) => [...list, r]);
  };

  const save = async () => {
    if (!img) return;
    setSaving(true);
    try {
      const out = document.createElement('canvas');
      out.width = img.width;
      out.height = img.height;
      const ctx = out.getContext('2d', { willReadFrequently: true })!;
      paint(ctx, img, regions);
      // Re-encoding also drops EXIF and other metadata from the original.
      let blob = await toBlob(out, 'image/png');
      if (!blob || blob.size > EVIDENCE_MAX_BYTES) blob = await toBlob(out, 'image/jpeg', 0.92);
      if (!blob) throw new ApiError('EVIDENCE_WRITE_TRUNCATED', 0);
      const fd = new FormData();
      fd.append('file', blob, blob.type === 'image/png' ? 'redacted.png' : 'redacted.jpg');
      await api.upload(`/evidence/redactEvidence/${evidence.id}`, fd);
      toast.success(t.saved, evidence.caption);
      setConfirm(false);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(t.failed, codeToText(err instanceof ApiError ? err.code : null, ui.common.state.genericError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-[min(1100px,95vw)]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-3">
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(v) => v && setMode(v as Mode)}
            aria-label={t.mode}
          >
            <ToggleGroupItem value="box" aria-label={t.box}>
              <RectangleHorizontal aria-hidden="true" />
              {t.box}
            </ToggleGroupItem>
            <ToggleGroupItem value="pixelate" aria-label={t.pixelate}>
              <Grid3x3 aria-hidden="true" />
              {t.pixelate}
            </ToggleGroupItem>
          </ToggleGroup>
          <div className="flex-1" />
          <span className="text-[13px] text-muted-foreground" aria-live="polite">
            {t.count(regions.length)}
          </span>
          <Tooltip label={t.undo}>
            <Button variant="ghost" size="icon" aria-label={t.undo} disabled={!regions.length} onClick={() => setRegions((l) => l.slice(0, -1))}>
              <Undo2 aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip label={t.clear}>
            <Button variant="ghost" size="icon" aria-label={t.clear} disabled={!regions.length} onClick={() => setRegions([])}>
              <Eraser aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>

        <div className="flex max-h-[65vh] min-h-[240px] items-center justify-center overflow-auto rounded-xl bg-muted p-2">
          {failed ? (
            <p className="m-0 text-sm text-muted-foreground">{t.loadFailed}</p>
          ) : !img ? (
            <Skeleton className="h-[360px] w-full rounded-lg" />
          ) : (
            <canvas
              ref={canvasRef}
              aria-label={t.canvas}
              role="img"
              className={cn('max-h-[62vh] max-w-full cursor-crosshair touch-none select-none rounded-md shadow-sm')}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => {
                start.current = null;
                setDraft(null);
              }}
            />
          )}
        </div>
        {mode === 'pixelate' && <p className="m-0 text-[13px] text-muted-foreground">{t.pixelateHint}</p>}

        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            <X aria-hidden="true" />
          </Button>
          <Button size="icon" aria-label={t.save} onClick={() => setConfirm(true)} disabled={!img || regions.length === 0 || saving}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t.confirmTitle}
        description={t.confirmBody}
        confirmLabel={t.confirm}
        cancelLabel={ui.common.actions.cancel}
        loading={saving}
        onConfirm={save}
      />
    </Dialog>
  );
}
