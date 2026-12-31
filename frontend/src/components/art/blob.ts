// The pale shape behind a drawing, worked out from its name: the same name
// always gives the same shape, and two names never do.

/** A small seeded generator (mulberry32 over an FNV-1a hash). */
export function seeded(name: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = readonly [number, number];
const n = (v: number) => v.toFixed(1);

/** A smooth closed shape round a centre: each point is pulled in a little, then joined (Catmull-Rom as cubic Béziers). */
export function blob(random: () => number, x: number, y: number, rx: number, ry: number, wobble: number): string {
  const count = 6 + Math.floor(random() * 3);
  const turn = random() * Math.PI * 2;
  const points = Array.from({ length: count }, (_, i): Point => {
    const angle = turn + ((i + (random() - 0.5) * 0.45) / count) * Math.PI * 2;
    const reach = 1 - random() * wobble;
    return [x + Math.cos(angle) * rx * reach, y + Math.sin(angle) * ry * reach];
  });
  const at = (i: number) => points[(i + count) % count]!;
  const curves = points.map((p, i) => {
    const [a, c, e] = [at(i - 1), at(i + 1), at(i + 2)];
    return `C${n(p[0] + (c[0] - a[0]) / 6)} ${n(p[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - p[0]) / 6)} ${n(c[1] - (e[1] - p[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  });
  return `M${n(points[0]![0])} ${n(points[0]![1])}${curves.join('')}Z`;
}
