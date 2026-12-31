import { DirectionalLight, ExtrudeGeometry, HemisphereLight, Mesh, MeshStandardMaterial, Shape, Vector3 } from 'three';
import { ease, Stage, type StageOptions } from './stage';

/** The palette, in the order the user gave it. */
const COLOURS = ['--slab-1', '--slab-2', '--slab-3', '--slab-4', '--slab-5'] as const;
const W = 1.5;
const H = 1.28;

function tile(): ExtrudeGeometry {
  const [w, h, r] = [W / 2, H / 2, 0.42];
  const s = new Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
  return new ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 6, curveSegments: 20 });
}

/** The sign-in scene: the palette's five colours as a cascade of floating slabs. They lean towards the pointer, and the one under it comes forward. */
export class SlabsScene extends Stage {
  protected override readonly tilt = 0.08;
  protected override readonly turn = 0;
  protected override readonly distance = 7;
  protected override readonly facing = true;
  private readonly slabs = COLOURS.map((token, i) => {
    const mesh = new Mesh(tile(), new MeshStandardMaterial({ roughness: 0.45 }));
    mesh.userData.id = String(i);
    this.body.add(mesh);
    return { token, mesh, lift: 0, grow: this.still ? 1 : 0 };
  });

  constructor(canvas: HTMLCanvasElement, opts: StageOptions) {
    super(canvas, opts);
    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(-2, 3.5, 5);
    this.scene.add(new HemisphereLight(0xffffff, 0x9a8a78, 1.8), key);
  }

  /** Decoration: there is nobody signed in to show anything about. */
  setNodes() {}

  protected paint() {
    for (const s of this.slabs) s.mesh.material.color.copy(this.token(s.token));
  }

  protected targets() {
    return this.slabs.map((s) => s.mesh);
  }

  protected spot(): Vector3 | null {
    return null;
  }

  protected move(dt: number) {
    this.slabs.forEach((s, i) => {
      if (this.clock > i * 0.12) s.grow += (1 - s.grow) * ease(dt, 3.4);
      s.lift += ((this.isOn(String(i)) ? 1 : 0) - s.lift) * (this.still ? 1 : ease(dt, 8));
      const k = i - 2;
      const float = this.still ? 0 : Math.sin(this.clock * 0.9 + i * 0.8) * 0.06;
      s.mesh.position.set(k * 0.46 + s.lift * 0.05, -k * 0.38 + float + s.lift * 0.12 - (1 - s.grow) * 1.2, k * 0.34 + s.lift * 0.42);
      s.mesh.rotation.set(this.still ? 0 : Math.sin(this.clock * 0.7 + i) * 0.04, -0.28 + s.lift * 0.22, s.lift * -0.04);
      s.mesh.scale.setScalar(Math.max(0.0001, s.grow));
    });
  }
}
