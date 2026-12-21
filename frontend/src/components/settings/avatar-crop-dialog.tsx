// Profile photo cropper. The tester picks a PNG/JPEG (checked for type and
// size before this opens), drags the photo inside a square frame and zooms
// with the slider or the wheel; Save renders the framed square to a 512 px
// image and hands it back for upload. No library: one <img> moved by a
// transform, and one canvas draw on save.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react';
import { ZoomIn, ZoomOut, Check, X } from '../icons';
import { ui } from '@vapt/content';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { pageZoom } from '../../lib/page-zoom';

const OUTPUT = 512; // px, square
const MAX_ZOOM = 4;

type Pos = { x: number; y: number }; // image top-left inside the frame, frame px

export function AvatarCropDialog({
  file,
  onCancel,
  onCropped,
  saving,
}: {
  file: File | null;
  onCancel: () => void;
  onCropped: (blob: Blob, name: string) => void;
  saving?: boolean;
}) {
  const t = ui.settings.account.profile.crop;
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState(280);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const drag = useRef<{ id: number; start: Pos; at: Pos } | null>(null);

  // Object URL for the picked file, revoked when it changes or closes.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    setNatural(null);
    setZoom(1);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // The frame is responsive; track its real size.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFrame(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [src]);

  // Scale at zoom 1: the photo just covers the frame.
  const base = natural ? Math.max(frame / natural.w, frame / natural.h) : 1;
  const scale = base * zoom;
  const dispW = natural ? natural.w * scale : 0;
  const dispH = natural ? natural.h * scale : 0;

  const clamp = useCallback(
    (p: Pos, w = dispW, h = dispH): Pos => ({
      x: Math.min(0, Math.max(frame - w, p.x)),
      y: Math.min(0, Math.max(frame - h, p.y)),
    }),
    [dispW, dispH, frame],
  );

  // Centre the photo when it loads or the frame resizes.
  useEffect(() => {
    if (!natural) return;
    setPos((p) => clamp(p.x === 0 && p.y === 0 ? { x: (frame - dispW) / 2, y: (frame - dispH) / 2 } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natural, frame]);

  /** Zoom keeping the frame centre fixed on the same point of the photo. */
  function zoomTo(next: number) {
    if (!natural) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const s1 = base * z;
    const cx = (frame / 2 - pos.x) / scale; // photo px under the centre
    const cy = (frame / 2 - pos.y) / scale;
    setZoom(z);
    setPos(clamp({ x: frame / 2 - cx * s1, y: frame / 2 - cy * s1 }, natural.w * s1, natural.h * s1));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, start: { x: e.clientX, y: e.clientY }, at: pos };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    // Pointer distances are unzoomed; the photo position is a zoomed CSS length.
    const z = pageZoom();
    setPos(clamp({ x: d.at.x + (e.clientX - d.start.x) / z, y: d.at.y + (e.clientY - d.start.y) / z }));
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }
  function onWheel(e: WheelEvent<HTMLDivElement>) {
    zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 24 : 6;
    const moves: Record<string, Pos> = {
      ArrowLeft: { x: step, y: 0 },
      ArrowRight: { x: -step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    };
    if (moves[e.key]) {
      e.preventDefault();
      setPos((p) => clamp({ x: p.x + moves[e.key].x, y: p.y + moves[e.key].y }));
    } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.1);
    else if (e.key === '-') zoomTo(zoom - 0.1);
  }

  function save() {
    const img = imgRef.current;
    if (!img || !natural || !file) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -pos.x / scale, -pos.y / scale, frame / scale, frame / scale, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob(
      (blob) => {
        if (blob) onCropped(blob, type === 'image/png' ? 'avatar.png' : 'avatar.jpg');
      },
      type,
      0.9,
    );
  }

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && !saving && onCancel()}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div
          ref={frameRef}
          role="img"
          aria-label={t.frameLabel}
          tabIndex={0}
          className="relative mx-auto aspect-square w-full max-w-[320px] cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
        >
          {src && (
            <img
              ref={imgRef}
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
              style={{ width: dispW || undefined, height: dispH || undefined, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          )}
          {/* Rule-of-thirds guide over the photo. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/60">
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} onClick={() => zoomTo(zoom - 0.2)} disabled={zoom <= 1}>
            <ZoomOut aria-hidden="true" />
          </Button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            aria-label={t.zoom}
            onChange={(e) => zoomTo(Number(e.target.value))}
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[rgb(var(--pri))]"
          />
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} onClick={() => zoomTo(zoom + 0.2)} disabled={zoom >= MAX_ZOOM}>
            <ZoomIn aria-hidden="true" />
          </Button>
        </div>
        <p className="m-0 text-center text-xs text-muted-foreground">{t.hint}</p>

        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={onCancel} disabled={saving}>
            <X aria-hidden="true" />
          </Button>
          <Button size="icon" aria-label={t.save} onClick={save} loading={saving} disabled={!natural}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
