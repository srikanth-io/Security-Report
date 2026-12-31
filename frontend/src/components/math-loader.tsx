import * as React from 'react';
import { ui } from '@security-report/content';
import { useLoaderPresence } from '../lib/loader-presence';
import { cn } from '../lib/utils';

// Spiral loader: an Archimedean spiral traced by 140 particles whose trail
// fades behind the head. No stroke and no pulse: the shape is steady and only
// the dots move. Drawn per frame with refs, not React state.
// Respects prefers-reduced-motion by drawing one still frame.

const PARTICLES = 140;
const TRAIL_SPAN = 0.12;
const DURATION_MS = 2400;
const TURNS = 4;
const BASE_R = 2;
const RADIUS_AMP = 2;
const DEPTH = 2.4 * 0.76; // fixed mid-level depth: no pulse
const SCALE = 1.8;
const SVG_NS = 'http://www.w3.org/2000/svg';

type Pt = { x: number; y: number };

// theta = TURNS·t, r = BASE_R + (1 − cos t)·(RADIUS_AMP + DEPTH)
function point(progress: number): Pt {
  const t = progress * Math.PI * 2;
  const theta = t * TURNS;
  const r = BASE_R + (1 - Math.cos(t)) * (RADIUS_AMP + DEPTH);
  return { x: 50 + Math.cos(theta) * r * SCALE, y: 50 + Math.sin(theta) * r * SCALE };
}

const wrap = (p: number) => ((p % 1) + 1) % 1;

export function MathLoader({
  size = 96,
  label = ui.common.state.loading,
  className,
  global = false,
}: {
  size?: number;
  label?: string;
  className?: string;
  /** The global API overlay's own loader: does not count as a local loader. */
  global?: boolean;
}) {
  useLoaderPresence(!global);
  const groupRef = React.useRef<SVGGElement>(null);

  React.useEffect(() => {
    const group = groupRef.current;
    if (!group) return;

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
      const progress = ((now - start) % DURATION_MS) / DURATION_MS;
      for (let i = 0; i < PARTICLES; i++) {
        const tail = i / (PARTICLES - 1);
        const p = point(wrap(progress - tail * TRAIL_SPAN));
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
        <g ref={groupRef} />
      </svg>
    </div>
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
