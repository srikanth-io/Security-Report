import { CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshStandardMaterial, Shape, Vector2, Vector3 } from 'three';
import { ease, Stage, type SceneNode, type StageOptions } from './stage';

type Tree = { node: SceneNode; at: Vector3; plant: Group; crown: Mesh<IcosahedronGeometry, MeshStandardMaterial>[]; trunk: Mesh<CylinderGeometry, MeshStandardMaterial>; hit: Mesh; height: number; grow: number; lift: number };

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const reach = (a: number) => 1.75 + Math.sin(a * 2 + 0.6) * 0.2 + Math.sin(a * 3 + 2.1) * 0.14;

/** A flat organic shape, `scale` of the island's own. */
function outline(scale: number): Shape {
  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return new Vector2(Math.cos(a) * reach(a) * scale, Math.sin(a) * reach(a) * scale);
  });
  const s = new Shape();
  s.moveTo(points[0]!.x, points[0]!.y);
  s.splineThru([...points.slice(1), points[0]!]);
  return s;
}

/** The client page's scene: a floating garden with one tree per engagement. More open findings, a taller tree. */
export class GardenScene extends Stage {
  protected override readonly tilt = 0.5;
  protected override readonly turn = 0.12;
  protected override readonly distance = 7.6;
  private readonly trees = new Group();
  private readonly layers: { mesh: Mesh<ExtrudeGeometry, MeshStandardMaterial>; token: string }[] = [];
  private list: Tree[] = [];

  constructor(canvas: HTMLCanvasElement, opts: StageOptions) {
    super(canvas, opts);
    const sun = new DirectionalLight(0xffffff, 2.1);
    sun.position.set(2.5, 5, 4);
    this.scene.add(new HemisphereLight(0xffffff, 0x8a7a68, 1.9), sun);
    // Grass, then soil in two smaller steps under it.
    for (const [scale, y, depth, token] of [
      [1, -0.66, 0.1, '--art-mist'],
      [0.93, -0.92, 0.2, '--art-earth'],
      [0.62, -1.18, 0.2, '--art-earth'],
    ] as const) {
      const geo = new ExtrudeGeometry(outline(scale), { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 72 });
      geo.rotateX(-Math.PI / 2);
      const mesh = new Mesh(geo, new MeshStandardMaterial({ roughness: 0.9 }));
      mesh.position.y = y;
      this.layers.push({ mesh, token });
      this.body.add(mesh);
    }
    this.body.add(this.trees);
  }

  protected paint() {
    for (const { mesh, token } of this.layers) mesh.material.color.copy(this.token(token));
    for (const t of this.list) {
      t.trunk.material.color.copy(this.token('--art-earth'));
      for (const c of t.crown) c.material.color.copy(this.token(t.node.token));
    }
  }

  setNodes(nodes: SceneNode[]) {
    this.empty(this.trees);
    const crowd = Math.max(0.42, Math.min(1, 2.6 / Math.sqrt(nodes.length || 1)));
    this.list = nodes.map((node, i) => {
      // A sunflower spiral keeps them evenly apart; the first ones stand near the middle.
      const r = Math.sqrt((i + 0.35) / Math.max(nodes.length, 5)) * 1.32;
      const at = new Vector3(Math.cos(i * GOLDEN) * r, -0.5, Math.sin(i * GOLDEN) * r);
      const height = (0.3 + node.weight * 0.62) * crowd;
      const width = (0.2 + node.weight * 0.13) * crowd;
      const plant = new Group();
      const trunk = new Mesh(new CylinderGeometry(0.028 * crowd, 0.05 * crowd, height, 8), new MeshStandardMaterial({ roughness: 1 }));
      trunk.position.y = height / 2;
      // Every tree has its own crown: one to three soft clouds.
      const crown = Array.from({ length: 1 + (i % 3) }, (_, k) => {
        const m = new Mesh(new IcosahedronGeometry(1, 4), new MeshStandardMaterial({ roughness: 0.75 }));
        const s = width * (1 - k * 0.22);
        m.scale.set(s, s * (1.15 - ((i * 7 + k * 3) % 4) * 0.08), s);
        m.position.set(k ? Math.cos(i + k * 2.4) * width * 0.75 : 0, height + s * 0.6 - k * width * 0.15, k ? Math.sin(i + k * 2.4) * width * 0.75 : 0);
        return m;
      });
      const hit = this.handle(node.id);
      hit.scale.setScalar(Math.max(0.17, width * 1.5));
      hit.position.set(at.x, at.y + height + width * 0.5, at.z);
      plant.add(trunk, ...crown);
      plant.position.copy(at);
      this.trees.add(plant, hit);
      return { node, at, plant, crown, trunk, hit, height, grow: this.still ? 1 : 0, lift: 0 };
    });
    this.move(0);
    this.recolor();
  }

  protected targets() {
    return [this.layers[0]!.mesh, ...this.list.map((t) => t.hit)];
  }

  protected spot(id: string) {
    const t = this.list.find((x) => x.node.id === id);
    return t ? t.hit.position : null;
  }

  /** Always seen from a little above: only the turn follows the tree. */
  protected override aim(id: string): [number, number] | null {
    const to = super.aim(id);
    return to && [to[0], this.tilt];
  }

  protected move(dt: number) {
    this.body.position.y = this.still ? 0.2 : 0.2 + Math.sin(this.clock * 0.9) * 0.05;
    this.list.forEach((t, i) => {
      if (this.clock > 0.25 + i * 0.07) t.grow += (1 - t.grow) * ease(dt, 4.5);
      t.lift += ((this.isOn(t.node.id) ? 1 : 0) - t.lift) * (this.still ? 1 : ease(dt, 9));
      t.plant.scale.setScalar(Math.max(0.0001, t.grow * (1 + t.lift * 0.3)));
      if (this.still) return;
      const breeze = 0.035 + t.lift * 0.09;
      t.plant.rotation.set(Math.sin(this.clock * 1.3 + i * 1.7) * breeze, 0, Math.cos(this.clock * 1.1 + i * 2.3) * breeze);
    });
  }
}
