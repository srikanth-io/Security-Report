import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Line, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, Points, PointsMaterial, QuadraticBezierCurve3, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three';
import { ease, Stage, type SceneNode, type StageOptions } from './stage';

type Beacon = { node: SceneNode; dir: Vector3; head: Mesh<SphereGeometry, MeshBasicMaterial>; halo: Sprite; stem: Line<BufferGeometry, LineBasicMaterial>; hit: Mesh; grow: number; lift: number };
type Pulse = { curve: QuadraticBezierCurve3; dot: Mesh<SphereGeometry, MeshBasicMaterial>; at: number; speed: number };

const R = 1.5;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Evenly spread points on a unit sphere. */
function spread(i: number, n: number, out = new Vector3()): Vector3 {
  const y = 1 - ((i + 0.5) / n) * 2;
  const r = Math.sqrt(1 - y * y);
  return out.set(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
}

function glow(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, 'rgba(255,255,255,0.9)');
  f.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** The dashboard's scene: a dotted globe with one beacon per engagement; those of one client are joined by an arc. */
export class GlobeScene extends Stage {
  private readonly marks = new Group();
  private readonly halo = glow();
  private readonly dots: Points<BufferGeometry, PointsMaterial>;
  private readonly core: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly rings: { line: LineLoop<BufferGeometry, LineBasicMaterial>; dot: Mesh<SphereGeometry, MeshBasicMaterial>; radius: number; speed: number }[] = [];
  private beacons: Beacon[] = [];
  private pulses: Pulse[] = [];

  constructor(canvas: HTMLCanvasElement, opts: StageOptions) {
    super(canvas, opts);
    this.body.add(this.marks);

    const n = 1100;
    const pos = new Float32Array(n * 3);
    const v = new Vector3();
    for (let i = 0; i < n; i++) spread(i, n, v).multiplyScalar(R).toArray(pos, i * 3);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    this.dots = new Points(geo, new PointsMaterial({ size: 0.03, transparent: true, opacity: 0.62, depthWrite: false }));
    // The dots are drawn twice, before and after a nearly solid core: the far
    // side shows through it faintly, which gives the globe its depth.
    const far = new Points(geo, this.dots.material);
    this.core = new Mesh(new SphereGeometry(R * 0.985, 48, 32), new MeshBasicMaterial({ transparent: true, opacity: 0.86 }));
    this.core.renderOrder = 1;
    this.dots.renderOrder = 2;
    this.body.add(far, this.core, this.dots);

    for (const [radius, x, z, speed] of [
      [1.95, 1.25, 0.2, 0.5],
      [2.2, 1.75, -0.45, -0.34],
    ] as const) {
      const pts = Array.from({ length: 128 }, (_, i) => new Vector3(Math.cos((i / 64) * Math.PI) * radius, Math.sin((i / 64) * Math.PI) * radius, 0));
      const line = new LineLoop(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ transparent: true, opacity: 0.16 }));
      line.rotation.set(x, 0, z);
      const dot = new Mesh(this.ball, new MeshBasicMaterial());
      dot.scale.setScalar(0.032);
      line.add(dot);
      this.scene.add(line);
      this.rings.push({ line, dot, radius, speed });
    }
  }

  protected paint() {
    const ink = this.token('--fg');
    this.dots.material.color.copy(ink);
    this.core.material.color.copy(this.token('--card'));
    for (const r of this.rings) {
      r.line.material.color.copy(ink);
      r.dot.material.color.copy(ink);
    }
    for (const b of this.beacons) {
      const c = this.token(b.node.token);
      b.head.material.color.copy(c);
      b.stem.material.color.copy(c);
      b.halo.material.color.copy(c);
    }
    for (const p of this.pulses) p.dot.material.color.copy(ink);
  }

  setNodes(nodes: SceneNode[]) {
    this.empty(this.marks);
    this.pulses = [];
    const slots = Math.max(nodes.length, 7);
    this.beacons = nodes.map((node, i) => {
      const dir = spread(i, slots, new Vector3());
      // Kept off the poles, where a beacon would never turn to the front.
      dir.y *= 0.72;
      dir.normalize();
      const head = new Mesh(this.ball, new MeshBasicMaterial());
      const hit = this.handle(node.id);
      const halo = new Sprite(new SpriteMaterial({ map: this.halo, transparent: true, depthWrite: false, opacity: 0.75 }));
      const stem = new Line(
        new BufferGeometry().setFromPoints([dir.clone().multiplyScalar(R), dir.clone().multiplyScalar(R + 0.12 + node.weight * 0.34)]),
        new LineBasicMaterial({ transparent: true, opacity: 0.8 }),
      );
      halo.renderOrder = stem.renderOrder = 2;
      this.marks.add(stem, head, halo, hit);
      return { node, dir, head, halo, stem, hit, grow: this.still ? 1 : 0, lift: 0 };
    });

    const groups = new Map<string, Beacon[]>();
    for (const b of this.beacons) if (b.node.group) groups.set(b.node.group, [...(groups.get(b.node.group) ?? []), b]);
    for (const list of groups.values()) {
      for (let i = 1; i < list.length && this.pulses.length < 24; i++) {
        const a = list[i - 1]!.dir.clone().multiplyScalar(R);
        const c = list[i]!.dir.clone().multiplyScalar(R);
        const mid = a.clone().add(c);
        // Opposite points have no middle: go over the top.
        if (mid.length() < 0.2) mid.set(0, 1, 0);
        const curve = new QuadraticBezierCurve3(a, mid.setLength(R * (1.25 + a.distanceTo(c) * 0.3)), c);
        const arc = new Line(new BufferGeometry().setFromPoints(curve.getPoints(48)), new LineBasicMaterial({ transparent: true, opacity: 0.28 }));
        arc.material.color.copy(this.token('--ter'));
        arc.renderOrder = 2;
        const dot = new Mesh(this.ball, new MeshBasicMaterial());
        dot.scale.setScalar(0.022);
        this.marks.add(arc, dot);
        this.pulses.push({ curve, dot, at: (i * 0.37) % 1, speed: 0.22 });
      }
    }
    this.move(0);
    this.recolor();
  }

  protected targets() {
    return [this.core, ...this.beacons.map((b) => b.hit)];
  }

  protected spot(id: string) {
    return this.beacons.find((b) => b.node.id === id)?.head.position ?? null;
  }

  protected move(dt: number) {
    this.beacons.forEach((b, i) => {
      // Each grows in after the one before it.
      if (this.clock > i * 0.06) b.grow += (1 - b.grow) * ease(dt, 5);
      b.lift += ((this.isOn(b.node.id) ? 1 : 0) - b.lift) * (this.still ? 1 : ease(dt, 12));
      const size = (0.045 + b.node.weight * 0.05) * b.grow * (1 + b.lift * 0.55);
      b.head.position.copy(b.dir).multiplyScalar(R + (0.12 + b.node.weight * 0.34) * b.grow);
      b.head.scale.setScalar(Math.max(0.0001, size));
      b.hit.position.copy(b.head.position);
      b.hit.scale.setScalar(Math.max(0.12, size * 1.8));
      const breathe = this.still ? 1 : 1 + Math.sin(this.clock * 2 + i) * 0.12;
      b.halo.position.copy(b.head.position);
      b.halo.scale.setScalar(Math.max(0.0001, size * 7 * breathe));
      b.stem.scale.setScalar(Math.max(0.0001, b.grow));
    });
    for (const p of this.pulses) {
      p.at = (p.at + dt * p.speed) % 1;
      p.curve.getPoint(p.at, p.dot.position);
    }
    for (const r of this.rings) r.dot.position.set(Math.cos(this.clock * r.speed) * r.radius, Math.sin(this.clock * r.speed) * r.radius, 0);
  }

  override dispose() {
    this.halo.dispose();
    super.dispose();
  }
}
