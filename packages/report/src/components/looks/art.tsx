import * as React from 'react';

/**
 * Drawings of the Fine Lines and Halftone templates: plain SVG worked out once,
 * so they print sharp at any size and need no image files.
 */

const n1 = (v: number) => v.toFixed(1);

/** A twisted ribbon of fine lines, like the pattern on a banknote; drawn in a w x h box. */
function ribbonPaths(w: number, h: number, count: number): { d: string; opacity: string }[] {
  const mid = h / 2;
  const amp = h * 0.42;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    let d = '';
    for (let k = 0; k <= 64; k++) {
      const u = k / 64;
      const y = mid + amp * (Math.sin(u * 5.2 + 0.4) * 0.82 * (1 - t * 1.75) + Math.sin(u * 9 + t * 2.6) * 0.3 * t + (t - 0.5) * 0.9 * Math.sin(u * 3.1 + 0.5));
      d += `${d ? 'L' : 'M'}${n1(u * w)} ${n1(y)}`;
    }
    return { d, opacity: (0.35 + 0.6 * Math.abs(0.5 - t) * 2).toFixed(2) };
  });
}
const RIBBON = ribbonPaths(300, 60, 18);

/** The ribbon on a chapter opener. `id` keeps the gradient of each drawing apart. */
export function Ribbon({ className, id, accent }: { className: string; id: string; accent: string }) {
  return (
    <svg className={className} viewBox="0 0 300 60" preserveAspectRatio="none" fill="none" strokeWidth=".7" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="300" y2="0">
          <stop offset="0" stopColor="#f3f8fc" />
          <stop offset=".55" stopColor={accent} />
          <stop offset="1" stopColor="#0a2540" />
        </linearGradient>
      </defs>
      {RIBBON.map((p, i) => <path key={i} d={p.d} stroke={`url(#${id})`} strokeOpacity={p.opacity} />)}
    </svg>
  );
}

/** A sheet of silk drawn in lines: it climbs from the lower left to the upper right and turns over twice. */
const SWEEP = Array.from({ length: 58 }, (_, i) => {
  const t = i / 57;
  let d = '';
  for (let k = 0; k <= 60; k++) {
    const u = k / 60;
    const rise = 345 - 235 * u * u * (3 - 2 * u);
    const y = rise + (t - 0.5) * 175 * Math.sin(u * 4.1 - 0.75) + 24 * Math.sin(u * 5.6 + t * 2.7);
    d += `${d ? 'L' : 'M'}${n1(u * 612)} ${n1(y)}`;
  }
  return { d, opacity: (0.3 + 0.65 * Math.abs(0.5 - t) * 2).toFixed(2) };
});

/** The drawing on the Fine Lines covers. */
export function Sweep({ className, id, accent }: { className: string; id: string; accent: string }) {
  return (
    <svg className={className} viewBox="0 0 612 450" fill="none" strokeWidth=".8" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="612" y2="0">
          <stop offset="0" stopColor="#cfe6f3" />
          <stop offset=".5" stopColor={accent} />
          <stop offset="1" stopColor="#0a3d7a" />
        </linearGradient>
      </defs>
      {SWEEP.map((p, i) => <path key={i} d={p.d} stroke={`url(#${id})`} strokeOpacity={p.opacity} />)}
    </svg>
  );
}

/** A CVSS score as a dial of 51 ticks, one per 0.2 points, in the current colour. */
export function Dial({ score }: { score: number }) {
  return (
    <svg viewBox="-50 -50 100 100" strokeLinecap="round" aria-hidden="true">
      {Array.from({ length: 51 }, (_, i) => {
        const a = ((135 + i * 5.4) * Math.PI) / 180;
        const on = i <= score * 5 && score > 0;
        const [c, s, inner] = [Math.cos(a), Math.sin(a), i % 5 ? 41 : 38];
        return <path key={i} d={`M${n1(c * inner)} ${n1(s * inner)}L${n1(c * 48)} ${n1(s * 48)}`} stroke={on ? 'currentColor' : '#ccd8e4'} strokeWidth={on ? 1.7 : 1} />;
      })}
    </svg>
  );
}

/** The 0 to 10 CVSS scale as a ruler, each tick in the colour of its severity. */
export function Ruler({ className }: { className: string }) {
  const colour = (v: number) => (v >= 9 ? '#b84a4a' : v >= 7 ? '#c4702f' : v >= 4 ? '#a9852c' : v > 0 ? '#3f71b8' : '#348460');
  return (
    <svg className={className} viewBox="0 0 504 42" aria-hidden="true">
      {Array.from({ length: 101 }, (_, i) => {
        const x = n1(6 + i * 4.92);
        return <path key={i} d={`M${x} ${i % 10 ? 10 : 2}V26`} stroke={colour(i / 10)} strokeWidth={i % 10 ? 1.3 : 2} />;
      })}
      {Array.from({ length: 11 }, (_, i) => <text key={i} x={n1(6 + i * 49.2)} y="38" fontSize="8" textAnchor="middle" fill="#5b6b82">{i}</text>)}
    </svg>
  );
}

const n2 = (v: number) => v.toFixed(2);
/** A circle as four curves: the PDF writer splits real arcs into many more pieces. */
const dot = (x: number, y: number, r: number) => {
  const k = n2(r * 0.4477);
  const [q, c] = [n2(r), n2(r * 0.5523)];
  return `M${n2(x - r)} ${y}c0-${c} ${k}-${q} ${q}-${q}s${q} ${k} ${q} ${q}-${k} ${q}-${q} ${q}-${q}-${k}-${q}-${q}Z`;
};

/**
 * Rows of dots, one path each in one flat colour. An SVG gradient here would
 * make the PDF several times larger.
 */
type Row = { d: string; at: number };
function rows(w: number, h: number, step: number, x0: number, radius: (x: number, y: number) => number): Row[] {
  const out: Row[] = [];
  for (let y = step / 2; y < h; y += step) {
    let d = '';
    for (let x = x0; x < w + step / 2; x += step) {
      const r = radius(x, y);
      if (r > 0.3) d += dot(x, y, r);
    }
    if (d) out.push({ d, at: y / h });
  }
  return out;
}

/** Dots that swell towards the right edge of a full page. */
const SHEET = rows(816, 1056, 17, 308, (x, y) => {
  const edge = 645 - 165 * Math.sin((y / 1056) * Math.PI * 1.15 + 0.15);
  return 7.6 * Math.max(0, Math.min(1, (x - 8 - edge) / 260)) ** 0.9;
});
/** A small patch that swells towards its top right corner. */
const PATCH = rows(196, 70, 10, 5, (x, y) => 4.6 * Math.max(0, Math.min(1, (1 - Math.hypot((200 - x) / 190, y / 82)) * 1.15)));

/** The colour `at` (0 to 1) of the way between two #rrggbb colours. */
function mix(from: string, to: string, at: number): string {
  const part = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * at)).join(',')})`;
}

export function Halftone({ className, from, to, patch }: { className: string; from: string; to: string; patch?: boolean }) {
  return (
    <svg className={className} viewBox={patch ? '0 0 200 70' : '0 0 816 1056'} aria-hidden="true">
      {(patch ? PATCH : SHEET).map((r) => <path key={r.at} d={r.d} fill={mix(from, to, r.at)} />)}
    </svg>
  );
}
