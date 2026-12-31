import { Color, Group, Mesh, MeshBasicMaterial, type Object3D, PerspectiveCamera, Raycaster, Scene, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';

/** One item of a scene: an engagement or a finding. */
export type SceneNode = {
  id: string;
  /** Colour token holding RGB channels, e.g. `--chart-crit`. */
  token: string;
  /** 0 to 1: how large the item is. */
  weight: number;
  /** Items that belong together. */
  group?: string;
};

export type StageOptions = {
  /** The item under the pointer (or focused from the list), and where it is on the canvas. */
  onPoint: (id: string | null, x: number, y: number) => void;
  onSelect: (id: string) => void;
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

/**
 * What every 3D scene shares: it turns by itself, can be dragged and thrown,
 * and turns to an item focused from outside. It draws only while it is on
 * screen and the tab is visible, at most at 2x pixel density. With reduced
 * motion it draws a still picture and redraws on change.
 *
 * Each scene is a subclass used on one screen only (scene.tsx).
 */
export abstract class Stage {
  protected readonly scene = new Scene();
  /** Everything that turns with a drag. */
  protected readonly body = new Group();
  protected readonly ball = new SphereGeometry(1, 20, 14);
  protected readonly still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  protected clock = 0;
  protected hovered: string | null = null;
  protected focused: string | null = null;
  protected readonly pointer = new Vector2(9, 9);
  /** Pitch at rest, own turning speed, and how far away the camera is. */
  protected readonly tilt: number = 0.32;
  protected readonly turn: number = 0.14;
  protected readonly distance: number = 7.4;
  /** Pulls the view back to the front instead of turning on. */
  protected readonly facing: boolean = false;

  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(34, 1, 0.1, 40);
  private readonly ray = new Raycaster();
  private readonly cleanup: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private visible = false;
  private drag: { x: number; y: number; moved: number } | null = null;
  private yaw = 0;
  private pitch = 0;
  private spin = 0;
  private enter = 0;

  constructor(
    protected readonly canvas: HTMLCanvasElement,
    private readonly opts: StageOptions,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.scene.add(this.body);
  }

  /** Called once, after the subclass is built. */
  start() {
    this.pitch = this.tilt;
    if (this.still) this.enter = 1;
    this.recolor();
    this.listen();
  }

  abstract setNodes(nodes: SceneNode[]): void;
  /** Reads the colour tokens again. */
  protected abstract paint(): void;
  /** Moves the parts; `dt` is 0 for a still picture. */
  protected abstract move(dt: number): void;
  /** What the pointer can hit: `userData.id` names the item, none means it only blocks. */
  protected abstract targets(): Object3D[];
  /** Where an item's label points, in the body's own space. */
  protected abstract spot(id: string): Vector3 | null;

  protected token(name: string): Color {
    // From the canvas: a panel can wear other tokens than the page.
    const raw = getComputedStyle(this.canvas).getPropertyValue(name).trim().split(/\s+/).map(Number);
    const [r = 128, g = 128, b = 128] = raw.length === 3 && raw.every(Number.isFinite) ? raw : [];
    return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  }

  protected isOn(id: string) {
    return id === this.hovered || id === this.focused;
  }

  /** An unseen ball that is easier to point at than the item itself. */
  protected handle(id: string): Mesh {
    const m = new Mesh(this.ball, new MeshBasicMaterial({ visible: false }));
    m.userData.id = id;
    return m;
  }

  /** Removes a group's children and frees what they hold. */
  protected empty(group: Group) {
    group.traverse((o) => {
      const m = o as Mesh;
      if (m.geometry && m.geometry !== this.ball && !(o as { isSprite?: boolean }).isSprite) m.geometry.dispose();
      (m.material as MeshBasicMaterial | undefined)?.dispose?.();
    });
    group.clear();
  }

  protected recolor() {
    this.paint();
    this.draw();
  }

  /** Turns the body so this item faces the viewer; null lets it turn again. */
  focus(id: string | null) {
    this.focused = id;
    if (!this.still) return;
    const to = id && this.aim(id);
    if (to) [this.yaw, this.pitch] = to;
    this.draw();
  }

  /** The turn and tilt that bring an item to the front. */
  protected aim(id: string): [number, number] | null {
    const p = this.spot(id);
    return p && [Math.atan2(-p.x, p.z), Math.asin(Math.max(-1, Math.min(1, p.y / (p.length() || 1)))) * 0.8];
  }

  private readonly frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    this.enter += (1 - this.enter) * ease(dt, 3.2);

    const to = this.focused && !this.drag ? this.aim(this.focused) : null;
    if (to) {
      this.yaw += wrap(to[0] - this.yaw) * ease(dt, 5);
      this.pitch += (to[1] - this.pitch) * ease(dt, 5);
      this.spin = 0;
    } else if (!this.drag) {
      // A thrown body slows back to its own gentle turn; it holds still under the pointer.
      this.spin += ((this.hovered ? 0 : this.turn) - this.spin) * ease(dt, 2.2);
      this.yaw += this.spin * dt;
      if (this.facing) this.yaw += (wrap(this.look(this.pointer.x) * 0.35 - this.yaw)) * ease(dt, 1.6);
      const tilt = this.facing ? this.tilt - this.look(this.pointer.y) * 0.2 : this.tilt;
      this.pitch += (tilt - this.pitch) * ease(dt, 1.2);
    }
    this.move(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private look = (v: number) => (Math.abs(v) > 1 ? 0 : v);

  private draw() {
    if (!this.canvas.clientWidth) return;
    if (this.still) this.move(0);
    this.body.rotation.set(this.pitch, this.yaw, 0);
    this.scene.scale.setScalar(0.8 + this.enter * 0.2);
    this.canvas.style.opacity = String(Math.min(1, this.enter * 1.4));
    this.renderer.render(this.scene, this.camera);
    this.point();
  }

  private point() {
    if (!this.drag) {
      this.ray.setFromCamera(this.pointer, this.camera);
      const hit = this.pointer.x > 1 ? undefined : this.ray.intersectObjects(this.targets(), false)[0];
      this.hovered = (hit?.object.userData.id as string | undefined) ?? null;
    }
    this.canvas.style.cursor = this.drag ? 'grabbing' : this.hovered ? 'pointer' : 'grab';
    const id = this.hovered ?? this.focused;
    const at = id && this.spot(id);
    if (!id || !at) return this.opts.onPoint(null, 0, 0);
    const v = this.body.localToWorld(at.clone()).project(this.camera);
    this.opts.onPoint(id, ((v.x + 1) / 2) * this.canvas.clientWidth, ((1 - v.y) / 2) * this.canvas.clientHeight);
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
    on('pointerup', () => {
      const click = this.drag && this.drag.moved < 5 ? this.hovered : null;
      this.drag = null;
      if (click) this.opts.onSelect(click);
    });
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
      // A narrow box is zoomed out, so nothing is cut off at the sides.
      this.camera.position.z = this.distance / Math.min(1, w / h);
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
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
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
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      (m.material as MeshBasicMaterial | undefined)?.dispose?.();
    });
    this.ball.dispose();
    this.renderer.dispose();
  }
}
