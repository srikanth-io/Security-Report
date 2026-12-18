import * as React from 'react';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';

// Rose-orbit loader: a rose curve r = 4 − s·cos(3θ) traced by a trail of
// 140 particles that fades behind the head. The curve rotates slowly and
// its petal depth pulses. Drawn per frame with refs, not React state.
// Respects prefers-reduced-motion by drawing one still frame.

const PARTICLES = 140;
const TRAIL_SPAN = 0.43;
const DURATION_MS = 5200;
const ROTATION_MS = 50000;
const PULSE_MS = 10000;
const STROKE = 7.5;
const ORBIT_R = 4;
const DETAIL = 1;
const PETALS = 3;
const SCALE = 5.5;
const SVG_NS = 'http://www.w3.org/2000/svg';

type Pt = { x: number; y: number };

function point(progress: number, detail: number): Pt {
  const t = progress * Math.PI * 2;
  const r = ORBIT_R - DETAIL * detail * Math.cos(PETALS * t);
  return { x: 50 + Math.cos(t) * r * SCALE, y: 50 + Math.sin(t) * r * SCALE };
}

const wrap = (p: number) => ((p % 1) + 1) % 1;

function detailScale(time: number): number {
  const a = ((time % PULSE_MS) / PULSE_MS) * Math.PI * 2;
  return 0.52 + ((Math.sin(a + 0.55) + 1) / 2) * 0.48;
}

function trackPath(detail: number, steps = 480): string {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const p = point(i / steps, detail);
    d += `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)} `;
  }
  return d.trim();
}

export function MathLoader({
  size = 96,
  label = ui.common.state.loading,
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  const groupRef = React.useRef<SVGGElement>(null);
  const pathRef = React.useRef<SVGPathElement>(null);

  React.useEffect(() => {
    const group = groupRef.current;
    const track = pathRef.current;
    if (!group || !track) return;

    const dots: SVGCircleElement[] = Array.from({ length: PARTICLES }, () => {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('fill', 'currentColor');
      group.appendChild(c);
      return c;
    });

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const start = performance.now();
    let raf = 0;

    const draw = (now: number) => {
      const time = now - start;
      const progress = (time % DURATION_MS) / DURATION_MS;
      const detail = detailScale(time);
      const rotation = -((time % ROTATION_MS) / ROTATION_MS) * 360;
      group.setAttribute('transform', `rotate(${rotation.toFixed(2)} 50 50)`);
      track.setAttribute('d', trackPath(detail));
      for (let i = 0; i < PARTICLES; i++) {
        const tail = i / (PARTICLES - 1);
        const p = point(wrap(progress - tail * TRAIL_SPAN), detail);
        const fade = Math.pow(1 - tail, 0.56);
        const node = dots[i];
        node.setAttribute('cx', p.x.toFixed(2));
        node.setAttribute('cy', p.y.toFixed(2));
        node.setAttribute('r', (0.9 + fade * 2.7).toFixed(2));
        node.setAttribute('opacity', (0.04 + fade * 0.96).toFixed(3));
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };

    draw(start);
    return () => {
      cancelAnimationFrame(raf);
      dots.forEach((d) => d.remove());
    };
  }, []);

  return (
    <div
      role="status"
      aria-label={label}
      className={cn('inline-flex shrink-0 text-foreground', className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%" fill="none" aria-hidden="true" style={{ overflow: 'visible' }}>
        <g ref={groupRef}>
          <path
            ref={pathRef}
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.1}
          />
        </g>
      </svg>
    </div>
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

/** Small boxed card holding the orbit and an optional caption. */
function LoaderCard({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="surface flex min-w-[200px] flex-col items-center gap-3 rounded-xl px-7 py-6">
      <MathLoader size={96} label={label} />
      <div className="text-sm font-semibold">{label}</div>
      {detail && <div className="text-[13px] text-muted-foreground">{detail}</div>}
    </div>
  );
}

/** Centred loader for a route or section whose shape is not known yet. */
export function PageLoader({ label = ui.common.loaders.page }: { label?: string }) {
  return (
    <div className="flex min-h-[320px] items-center justify-center">
      <LoaderCard label={label} />
    </div>
  );
}

/** Long-job loader: the orbit in a card with a caption. */
export function JobLoader({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="flex justify-center rounded-xl bg-muted p-7">
      <LoaderCard label={label} detail={detail} />
    </div>
  );
}
