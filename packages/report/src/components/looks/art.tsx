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
const RIBBON = ribbonPaths(816, 270, 46);
const RIBBON_SMALL = ribbonPaths(300, 60, 18);

/** `id` keeps the gradient of each drawing apart; `accent` is its middle colour. */
export function Ribbon({ className, id, accent, small }: { className: string; id: string; accent: string; small?: boolean }) {
  const [w, h] = small ? [300, 60] : [816, 270];
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" fill="none" strokeWidth={small ? 0.7 : 1.1} aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={w} y2="0">
          <stop offset="0" stopColor={small ? '#ffffff' : '#0a3d7a'} />
          <stop offset=".55" stopColor={accent} />
          <stop offset="1" stopColor="#0a2540" />
        </linearGradient>
      </defs>
      {(small ? RIBBON_SMALL : RIBBON).map((p, i) => <path key={i} d={p.d} stroke={`url(#${id})`} strokeOpacity={p.opacity} />)}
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
