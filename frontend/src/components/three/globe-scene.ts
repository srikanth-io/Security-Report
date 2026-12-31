import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

/** One beacon on the globe. */
export type GlobeNode = {
  id: string;
  /** Colour token holding RGB channels, e.g. `--chart-crit`. */
  token: string;
  /** 0 to 1: how tall and large the beacon is. */
  weight: number;
  /** Beacons of one group are joined by an arc. */
  group?: string;
};

type Options = {
  /** Fixed dark colours, for panels that are dark in both themes. */
  dark?: boolean;
  /** The beacon under the pointer (or focused from the list), and where it is on the canvas. */
  onPoint: (id: string | null, x: number, y: number) => void;
  onSelect: (id: string) => void;
};

type Beacon = { node: GlobeNode; dir: Vector3; head: Mesh; halo: Sprite; stem: Line; hit: Mesh; grow: number; lift: number };
type Pulse = { curve: QuadraticBezierCurve3; dot: Mesh; at: number; speed: number };

const R = 1.5;
const TILT = 0.32;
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

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The security map: a dotted globe with one beacon per item. It turns by
 * itself, can be dragged, and turns to a beacon focused from outside. It draws
 * only while it is on screen and the tab is visible, and at most at 2x pixel
 * density. With reduced motion it draws a still picture and redraws on change.
 */
export class GlobeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(34, 1, 0.1, 30);
  private readonly globe = new Group();
  private readonly marks = new Group();
  private readonly halo = glow();
  private readonly ball = new SphereGeometry(1, 20, 14);
  private readonly dots: Points<BufferGeometry, PointsMaterial>;
  private readonly core: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly rings: { line: LineLoop<BufferGeometry, LineBasicMaterial>; dot: Mesh<SphereGeometry, MeshBasicMaterial>; radius: number; speed: number }[] = [];
  private beacons: Beacon[] = [];
  private pulses: Pulse[] = [];
  private readonly ray = new Raycaster();
  private readonly pointer = new Vector2(9, 9);
  private readonly still: boolean;
  private readonly cleanup: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private clock = 0;
  private visible = false;
  private hovered: string | null = null;
  private focused: string | null = null;
  private drag: { x: number; y: number; moved: number } | null = null;
  private yaw = 0;
  private pitch = TILT;
  private spin = 0;
  private enter = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: Options,
  ) {
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.camera.position.z = 7.4;
    this.scene.add(this.globe);
    this.globe.add(this.marks);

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
    this.globe.add(far, this.core, this.dots);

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

    this.recolor();
    if (this.still) this.enter = 1;
    this.listen();
  }

  private token(name: string): Color {
    // From the canvas: a panel can wear other tokens than the page.
    const raw = getComputedStyle(this.canvas).getPropertyValue(name).trim().split(/\s+/).map(Number);
    const [r = 128, g = 128, b = 128] = raw.length === 3 && raw.every(Number.isFinite) ? raw : [];
    return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  }

  private recolor() {
    const ink = this.token(this.opts.dark ? '--panel-fg' : '--fg');
    const card = this.token(this.opts.dark ? '--panel' : '--card');
    this.dots.material.color.copy(ink);
    this.core.material.color.copy(card);
    for (const r of this.rings) {
      r.line.material.color.copy(ink);
      r.dot.material.color.copy(ink);
    }
    for (const b of this.beacons) {
      const c = this.token(b.node.token);
      (b.head.material as MeshBasicMaterial).color.copy(c);
      (b.stem.material as LineBasicMaterial).color.copy(c);
      b.halo.material.color.copy(c);
    }
    for (const p of this.pulses) (p.dot.material as MeshBasicMaterial).color.copy(ink);
    this.draw();
  }

  setNodes(nodes: GlobeNode[]) {
    this.clearMarks();
    const slots = Math.max(nodes.length, 7);
    this.beacons = nodes.map((node, i) => {
      const dir = spread(i, slots, new Vector3());
      // Kept off the poles, where a beacon would never turn to the front.
      dir.y *= 0.72;
      dir.normalize();
      const head = new Mesh(this.ball, new MeshBasicMaterial());
      const hit = new Mesh(this.ball, new MeshBasicMaterial({ visible: false }));
      hit.userData.id = node.id;
      const halo = new Sprite(new SpriteMaterial({ map: this.halo, transparent: true, depthWrite: false, opacity: 0.75 }));
      const stem = new Line(new BufferGeometry().setFromPoints([dir.clone().multiplyScalar(R), dir.clone().multiplyScalar(R + 0.12 + node.weight * 0.34)]), new LineBasicMaterial({ transparent: true, opacity: 0.8 }));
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
        (arc.material as LineBasicMaterial).color.copy(this.token('--ter'));
        arc.renderOrder = 2;
        const dot = new Mesh(this.ball, new MeshBasicMaterial());
        dot.scale.setScalar(0.022);
        this.marks.add(arc, dot);
        this.pulses.push({ curve, dot, at: (i * 0.37) % 1, speed: 0.22 });
      }
    }
    this.place(0);
    this.recolor();
  }

  /** Turns the globe so this beacon faces the viewer; null lets it spin again. */
  focus(id: string | null) {
    this.focused = id;
    if (this.still) {
      const b = this.beacons.find((x) => x.node.id === id);
      if (b) {
        this.yaw = Math.atan2(-b.dir.x, b.dir.z);
        this.pitch = Math.asin(b.dir.y) * 0.8;
      }
      this.draw();
    }
  }

  private clearMarks() {
    for (const o of [...this.marks.children]) {
      this.marks.remove(o);
      const m = o as Mesh;
      if (m.geometry && m.geometry !== this.ball && !(o instanceof Sprite)) m.geometry.dispose();
      (m.material as MeshBasicMaterial | undefined)?.dispose();
    }
    this.beacons = [];
    this.pulses = [];
  }

  /** Beacon sizes; each grows in after the one before it. */
  private place(dt: number) {
    this.beacons.forEach((b, i) => {
      if (this.clock > i * 0.06) b.grow += (1 - b.grow) * (1 - Math.exp(-dt * 5));
      const on = b.node.id === this.hovered || b.node.id === this.focused;
      b.lift += ((on ? 1 : 0) - b.lift) * (this.still ? 1 : 1 - Math.exp(-dt * 12));
      const size = (0.045 + b.node.weight * 0.05) * b.grow * (1 + b.lift * 0.55);
      const top = R + (0.12 + b.node.weight * 0.34) * b.grow;
      b.head.position.copy(b.dir).multiplyScalar(top);
      b.head.scale.setScalar(Math.max(0.0001, size));
      b.hit.position.copy(b.head.position);
      b.hit.scale.setScalar(Math.max(0.12, size * 1.8));
      const breathe = this.still ? 1 : 1 + Math.sin(this.clock * 2 + i) * 0.12;
      b.halo.position.copy(b.head.position);
      b.halo.scale.setScalar(Math.max(0.0001, size * 7 * breathe));
      b.stem.scale.setScalar(Math.max(0.0001, b.grow));
    });
  }

  private readonly frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    this.enter += (1 - this.enter) * (1 - Math.exp(-dt * 3.2));

    const target = this.beacons.find((b) => b.node.id === this.focused);
    if (target && !this.drag) {
      const k = 1 - Math.exp(-dt * 5);
      this.yaw += wrap(Math.atan2(-target.dir.x, target.dir.z) - this.yaw) * k;
      this.pitch += (Math.asin(target.dir.y) * 0.8 - this.pitch) * k;
      this.spin = 0;
    } else if (!this.drag) {
      // A thrown globe slows back to its own gentle turn; it holds still under the pointer.
      const rest = this.hovered ? 0 : 0.14;
      this.spin += (rest - this.spin) * (1 - Math.exp(-dt * 2.2));
      this.yaw += this.spin * dt;
      this.pitch += (TILT - this.pitch) * (1 - Math.exp(-dt * 1.2));
    }
    this.place(dt);
    for (const p of this.pulses) {
      p.at = (p.at + dt * p.speed) % 1;
      p.curve.getPoint(p.at, p.dot.position);
    }
    for (const r of this.rings) r.dot.position.set(Math.cos(this.clock * r.speed) * r.radius, Math.sin(this.clock * r.speed) * r.radius, 0);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private draw() {
    if (!this.canvas.clientWidth) return;
    this.globe.rotation.set(this.pitch, this.yaw, 0);
    this.scene.scale.setScalar(0.8 + this.enter * 0.2);
    this.canvas.style.opacity = String(Math.min(1, this.enter * 1.4));
    if (this.still) this.place(0);
    this.renderer.render(this.scene, this.camera);
    this.point();
  }

  private point() {
    if (!this.drag) {
      this.ray.setFromCamera(this.pointer, this.camera);
      const hits = this.pointer.x > 1 ? [] : this.ray.intersectObjects([this.core, ...this.beacons.map((b) => b.hit)], false);
      const id = (hits[0]?.object.userData.id as string | undefined) ?? null;
      this.hovered = id;
    }
    const b = this.beacons.find((x) => x.node.id === (this.hovered ?? this.focused));
    this.canvas.style.cursor = this.drag ? 'grabbing' : this.hovered ? 'pointer' : 'grab';
    if (!b) return this.opts.onPoint(null, 0, 0);
    const v = b.head.getWorldPosition(new Vector3()).project(this.camera);
    this.opts.onPoint(b.node.id, ((v.x + 1) / 2) * this.canvas.clientWidth, ((1 - v.y) / 2) * this.canvas.clientHeight);
  }

  private run() {
    const go = this.visible && !document.hidden && !this.still;
    if (go && !this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } else if (!go && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private listen() {
    const c = this.canvas;
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      c.addEventListener(type, fn);
      this.cleanup.push(() => c.removeEventListener(type, fn));
    };
    const aim = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    };
    on('pointerdown', (e) => {
      aim(e);
      this.draw();
      this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
      c.setPointerCapture(e.pointerId);
    });
    on('pointermove', (e) => {
      aim(e);
      if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        this.yaw += dx * 0.007;
        this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch + dy * 0.005));
        this.spin = Math.max(-5, Math.min(5, dx * 0.35));
        this.drag = { x: e.clientX, y: e.clientY, moved: this.drag.moved + Math.abs(dx) + Math.abs(dy) };
      }
      if (this.still) this.draw();
    });
    const end = () => {
      const click = this.drag && this.drag.moved < 5 ? this.hovered : null;
      this.drag = null;
      if (click) this.opts.onSelect(click);
    };
    on('pointerup', end);
    on('pointercancel', () => (this.drag = null));
    on('pointerleave', () => {
      this.pointer.set(9, 9);
      if (this.still) this.draw();
    });

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = c.parentElement ?? c;
      if (!w || !h) return;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      // A narrow box is zoomed out, so the rings are never cut off.
      this.camera.position.z = 7.4 / Math.min(1, w / h);
      this.camera.updateProjectionMatrix();
      this.draw();
    });
    resize.observe(c.parentElement ?? c);
    const seen = new IntersectionObserver(([e]) => {
      this.visible = !!e?.isIntersecting;
      this.run();
    });
    seen.observe(c);
    const theme = new MutationObserver(() => this.recolor());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-palette'] });
    const tab = () => this.run();
    document.addEventListener('visibilitychange', tab);
    this.cleanup.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener('visibilitychange', tab),
    );
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.cleanup.forEach((f) => f());
    this.clearMarks();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      (m.material as MeshBasicMaterial | undefined)?.dispose?.();
    });
    this.ball.dispose();
    this.halo.dispose();
    this.renderer.dispose();
  }
}
