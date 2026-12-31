import { type BufferAttribute, BufferGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, Line, LineBasicMaterial, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { ease, Stage, type SceneNode, type StageOptions } from './stage';

type Drop = { node: SceneNode; dir: Vector3; far: number; drop: Mesh<SphereGeometry, MeshStandardMaterial>; strand: Line<BufferGeometry, LineBasicMaterial>; hit: Mesh; grow: number; lift: number };

const R = 0.98;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** The engagement's scene: a living cell, with one drop per open finding held on a strand. The worse the finding, the larger and closer its drop. */
export class CellScene extends Stage {
  protected override readonly tilt = 0.18;
  protected override readonly turn = 0.18;
  private readonly cell: Mesh<SphereGeometry, MeshStandardMaterial>;
  private readonly seed: Mesh<SphereGeometry, MeshStandardMaterial>;
  private readonly rest: Float32Array;
  private readonly drops = new Group();
  private list: Drop[] = [];

  constructor(canvas: HTMLCanvasElement, opts: StageOptions) {
    super(canvas, opts);
    const key = new DirectionalLight(0xffffff, 2.4);
    key.position.set(-3, 4, 5);
    this.scene.add(new HemisphereLight(0xffffff, 0x6a5a4c, 1.7), key);
    this.cell = new Mesh(new SphereGeometry(R, 72, 48), new MeshStandardMaterial({ roughness: 0.85, transparent: true, opacity: 0.9 }));
    this.rest = Float32Array.from(this.cell.geometry.attributes.position!.array);
    this.seed = new Mesh(new SphereGeometry(0.4, 32, 24), new MeshStandardMaterial({ roughness: 0.5 }));
    this.cell.renderOrder = 1;
    this.body.add(this.seed, this.cell, this.drops);
  }

  protected paint() {
    this.cell.material.color.copy(this.token('--art-mist'));
    this.seed.material.color.copy(this.token('--art-leaf'));
    for (const d of this.list) {
      d.drop.material.color.copy(this.token(d.node.token));
      d.strand.material.color.copy(this.token('--fg'));
    }
  }

  setNodes(nodes: SceneNode[]) {
    this.empty(this.drops);
    const slots = Math.max(nodes.length, 6);
    this.list = nodes.map((node, i) => {
      const y = (1 - ((i + 0.5) / slots) * 2) * 0.82;
      const r = Math.sqrt(1 - y * y);
      const dir = new Vector3(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
      const drop = new Mesh(new SphereGeometry(1, 28, 20), new MeshStandardMaterial({ roughness: 0.8 }));
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(17 * 3), 3));
      const strand = new Line(geo, new LineBasicMaterial({ transparent: true, opacity: 0.4 }));
      strand.frustumCulled = false;
      const hit = this.handle(node.id);
      this.drops.add(strand, drop, hit);
      return { node, dir, far: 2.02 - node.weight * 0.42 + (i % 3) * 0.08, drop, strand, hit, grow: this.still ? 1 : 0, lift: 0 };
    });
    this.move(0);
    this.recolor();
  }

  protected targets() {
    return [this.cell, ...this.list.map((d) => d.hit)];
  }

  protected spot(id: string) {
    return this.list.find((d) => d.node.id === id)?.drop.position ?? null;
  }

  /** How far the skin is from the centre in a direction, just now. */
  private skin(x: number, y: number, z: number): number {
    const t = this.clock * 0.7;
    let out = 1 + 0.07 * Math.sin(x * 2.3 + t * 1.1) + 0.06 * Math.sin(y * 3.1 - t * 0.9 + z) + 0.05 * Math.sin(z * 2.7 + t * 1.4 + x * 1.3);
    // It reaches towards the finding being pointed at.
    for (const d of this.list) if (d.lift > 0.01) out += d.lift * 0.26 * Math.max(0, x * d.dir.x + y * d.dir.y + z * d.dir.z) ** 7;
    return out;
  }

  protected move(dt: number) {
    const at = this.cell.geometry.attributes.position as BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [this.rest[i * 3]!, this.rest[i * 3 + 1]!, this.rest[i * 3 + 2]!];
      const s = this.skin(x / R, y / R, z / R);
      at.setXYZ(i, x * s, y * s, z * s);
    }
    at.needsUpdate = true;
    this.cell.geometry.computeVertexNormals();
    this.seed.position.set(Math.sin(this.clock * 0.5) * 0.12, Math.cos(this.clock * 0.7) * 0.1, Math.sin(this.clock * 0.4 + 1) * 0.12);

    this.list.forEach((d, i) => {
      if (this.clock > 0.2 + i * 0.05) d.grow += (1 - d.grow) * ease(dt, 4);
      d.lift += ((this.isOn(d.node.id) ? 1 : 0) - d.lift) * (this.still ? 1 : ease(dt, 9));
      const edge = R * this.skin(d.dir.x, d.dir.y, d.dir.z);
      const bob = this.still ? 0 : Math.sin(this.clock * 1.2 + i * 1.9) * 0.05;
      const far = edge + (d.far + bob - edge) * d.grow;
      const size = (0.055 + d.node.weight * 0.085) * Math.max(0.0001, d.grow) * (1 + d.lift * 0.5);
      d.drop.position.copy(d.dir).multiplyScalar(far);
      // Drawn out a little along its strand, like a drop.
      d.drop.scale.set(size, size, size * 1.18);
      d.drop.lookAt(this.body.localToWorld(new Vector3()));
      d.hit.position.copy(d.drop.position);
      d.hit.scale.setScalar(Math.max(0.13, size * 1.5));
      const line = d.strand.geometry.attributes.position as BufferAttribute;
      for (let k = 0; k <= 16; k++) {
        const p = k / 16;
        const reach = edge * 0.97 + (far - edge * 0.97) * p;
        const sway = Math.sin(p * Math.PI) * 0.07 * Math.sin(this.clock * 1.6 + i);
        line.setXYZ(k, d.dir.x * reach - d.dir.z * sway, d.dir.y * reach + sway * 0.6, d.dir.z * reach + d.dir.x * sway);
      }
      line.needsUpdate = true;
    });
  }
}
