import { ui } from '@vapt/content';
import { cn } from '../lib/utils';

// Mathematical loaders (LC50). Parametric curves drawn twice: a track in
// --bd2 and the same path in --pri with a short dash travelling along it.
//   lemniscate — route and page loading, full-page overlay (default)
//   lissajous  — long jobs: PDF render, backup, restore
//   wave       — inline: buttons, loading toasts, table cells
type Kind = 'lemniscate' | 'lissajous';

function path(kind: Kind): string {
  const n = kind === 'lemniscate' ? 120 : 180;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI;
    let x: number;
    let y: number;
    if (kind === 'lemniscate') {
      const d = 1 + Math.sin(t) ** 2;
      x = 50 + (40 * Math.cos(t)) / d;
      y = 25 + (40 * Math.sin(t) * Math.cos(t)) / d;
    } else {
      x = 50 + 38 * Math.sin(3 * t + Math.PI / 2);
      y = 25 + 20 * Math.sin(2 * t);
    }
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return pts.join(' ') + ' Z';
}

const PATHS: Record<Kind, string> = { lemniscate: path('lemniscate'), lissajous: path('lissajous') };

export function MathLoader({
  kind = 'lemniscate',
  size = 140,
  label = ui.common.state.loading,
  className,
}: {
  kind?: Kind;
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      role="status"
      aria-label={label}
      width={size}
      height={size / 2}
      viewBox="0 0 100 50"
      className={cn('shrink-0', className)}
    >
      <path className="mtr" d={PATHS[kind]} />
      <path className="mth" pathLength={100} d={PATHS[kind]} />
    </svg>
  );
}

/** Five dots on a sine wave. `sm` fits inside a button; `md` stands alone. */
export function WaveLoader({
  size = 'md',
  label = ui.common.state.loading,
  className,
}: {
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}) {
  const dot = size === 'sm' ? 4 : 8;
  const amp = size === 'sm' ? 3 : 7;
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex items-center', size === 'sm' ? 'h-4 gap-[3px]' : 'h-7 gap-1.5', className)}
      style={{ ['--wv-amp' as string]: `${amp}px` }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="wv" style={{ width: dot, height: dot, animationDelay: `${-1.2 + i * 0.12}s` }} />
      ))}
    </span>
  );
}

/** Centred loader for a route or section whose shape is not known yet. */
export function PageLoader({ label = ui.common.loaders.page }: { label?: string }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3">
      <MathLoader label={label} />
      <div className="font-semibold">{label}</div>
    </div>
  );
}

/** Long-job loader: lissajous curve with a progress line under it. */
export function JobLoader({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl bg-muted p-7">
      <MathLoader kind="lissajous" label={label} />
      <div className="font-semibold">{label}</div>
      {detail && <div className="text-[13px] text-muted-foreground">{detail}</div>}
    </div>
  );
}
