/**
 * What is broken on a car, on screen.
 *
 *   const parts = await loadCarParts(partsUrl);         // once for each chassis, its -parts.glb
 *   const damage = new DamageView(raceCar, parts);      // once per car, after castShadows()
 *   damage.show({ frontWingLeft: 2, tyreRL: 2 });
 *   damage.show({});                                    // repaired
 *
 * It is cheap to call every frame: it does nothing until something changes. A whole car is drawn as
 * before; only a damaged one is drawn in pieces. The pieces keep the car's own coordinates and are
 * bent by moving them as a whole, so the livery stays on them.
 */
import type { RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';

const CORNERS = ['FL', 'FR', 'RL', 'RR'] as const;
type Corner = (typeof CORNERS)[number];

/** 0 fine, 1 damaged, 2 broken. */
export type DamageLevel = 0 | 1 | 2;
/** The parts that can break, by the names the race rules use. Left is the car's own left. */
export type DamagePart = 'frontWingLeft' | 'frontWingRight' | 'rearWing' | `suspension${Corner}` | `tyre${Corner}`;
/** A part that isn't mentioned is fine. */
export type CarDamage = Partial<Record<DamagePart, DamageLevel>>;

export type CarParts = ReadonlyMap<string, THREE.Object3D>;

/** The pieces, by name. `data` is the .glb file itself, or where to fetch it. */
export async function loadCarParts(data: string | ArrayBuffer): Promise<CarParts> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  const { scene } = typeof data === 'string' ? await loader.loadAsync(data) : await loader.parseAsync(data, '');
  return new Map(scene.children[0]!.children.map((part) => [part.name, part]));
}

/** A turn around a point of the car, radians and metres. */
interface Bend {
  about: [number, number, number];
  turn: [number, number, number];
}

const WHOLE = [0, 0, 0, 0, 0, 0, 0, false, false, false, false].join();

/** How far a flat tyre lets its corner down. */
const SAG = 0.055;

function meshesOf(object: THREE.Object3D): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] {
  const found: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) found.push(o);
  });
  return found;
}

function bend(object: THREE.Object3D, { about, turn }: Bend): void {
  object.rotation.set(...turn);
  const pivot = new THREE.Vector3(...about);
  object.position.copy(pivot).sub(pivot.clone().applyEuler(object.rotation));
}

export class DamageView {
  /** What `show` last showed. A new car is whole. */
  private shown = WHOLE;
  private readonly body: THREE.Object3D;
  /** Made when the car is first damaged. */
  private pieces: Map<string, THREE.Object3D> | null = null;
  /** How high the top of the rear wing sits. The two chassis differ. */
  private readonly wingHeight: number;
  private readonly hubs = new Map<Corner, THREE.Group>();
  /** The whole wheels' own meshes, hidden while the tyre is flat. */
  private readonly wheelMeshes = new Map<Corner, THREE.Object3D[]>();
  private readonly numbers: { mesh: THREE.Object3D; matrix: THREE.Matrix4 }[] = [];

  constructor(
    private readonly car: RaceCar,
    private readonly parts: CarParts,
  ) {
    this.body = car.object.getObjectByName('Body')!;
    this.wingHeight = new THREE.Box3().setFromObject(parts.get('RearWing_Top')!).min.y;
  }

  show(damage: CarDamage): void {
    const level = (part: DamagePart): DamageLevel => damage[part] ?? 0;
    const wings = [level('frontWingLeft'), level('frontWingRight'), level('rearWing')] as const;
    const arms = CORNERS.map((c) => level(`suspension${c}`));
    // A tyre at 1 is losing air: there's nothing to see yet.
    const flat = CORNERS.map((c) => level(`tyre${c}`) === 2);
    const key = [...wings, ...arms, ...flat].join();
    if (key === this.shown) return;
    this.shown = key;

    const pieces = (this.pieces ??= this.takeApart());
    // Only a broken body needs its pieces. With just a flat tyre it is still in one.
    const apart = [...wings, ...arms].some((l) => l > 0);
    this.body.visible = !apart;
    for (const [name, piece] of pieces) {
      if (name.startsWith('Flat')) continue;
      piece.visible = apart;
      piece.position.set(0, 0, 0);
      piece.rotation.set(0, 0, 0);
    }
    this.frontWing('L', 1, wings[0]);
    this.frontWing('R', -1, wings[1]);
    this.rearWing(wings[2]);
    CORNERS.forEach((corner, i) => this.corner(corner, flat[i]!, arms[i]!));
  }

  private frontWing(side: 'L' | 'R', s: 1 | -1, state: DamageLevel): void {
    const [inner, outer] = [this.pieces!.get(`FrontWing_${side}_In`)!, this.pieces!.get(`FrontWing_${side}_Out`)!];
    if (state === 1) bend(outer, { about: [s * 0.46, 0.13, 2.26], turn: [0.06, s * 0.3, s * -0.1] });
    if (state === 2) {
      outer.visible = false;
      bend(inner, { about: [0, 0.12, 2.26], turn: [0.05, 0, s * -0.07] });
    }
  }

  private rearWing(state: DamageLevel): void {
    const piece = (name: string) => this.pieces!.get(`RearWing_${name}`)!;
    const [top, low, left, right] = ['Top', 'Low', 'Plate_L', 'Plate_R'].map(piece) as [THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D];
    if (state === 1) {
      // One endplate has let go, and the wing hangs from the other.
      const fallen: Bend = { about: [-0.5, this.wingHeight, -2.2], turn: [-0.18, 0.1, -0.24] };
      bend(top, fallen);
      bend(left, { about: [0.51, 0.42, -2.2], turn: [-0.12, 0, -0.5] });
      bend(right, { about: [-0.51, 0.42, -2.2], turn: [-0.05, 0, 0.08] });
    }
    if (state === 2) {
      for (const gone of [top, left, right]) gone.visible = false;
      bend(low, { about: [0, 0.5, -2.2], turn: [-0.1, 0, 0.14] });
    }
    // The race numbers are on the endplates.
    for (const { mesh, matrix } of this.numbers) {
      const board = mesh.name === 'Plate_left' ? left : right;
      board.updateMatrix();
      mesh.visible = state !== 2;
      matrix.clone().premultiply(board.matrix).decompose(mesh.position, mesh.quaternion, mesh.scale);
    }
  }

  private corner(corner: Corner, flat: boolean, bent: DamageLevel): void {
    const hub = this.hubs.get(corner)!;
    const s = corner.endsWith('L') ? 1 : -1;
    const front = corner.startsWith('F');
    hub.position.set(0, flat ? -SAG : 0, 0);
    hub.rotation.set(0, 0, 0);
    if (bent) {
      const much = bent === 2 ? 1 : 0.4; // Leaning, or splayed out.
      hub.position.add(new THREE.Vector3(s * -0.03, 0.035, front ? -0.09 : -0.06).multiplyScalar(much));
      hub.rotation.set(0, s * much * (front ? -0.3 : 0.16), s * much * 0.3);
      bend(this.pieces!.get(`Arms_${corner}`)!, { about: [s * 0.14, 0.3, front ? 1.36 : -1.56], turn: [0, s * much * 0.14, s * much * 0.1] });
    }
    for (const mesh of this.wheelMeshes.get(corner)!) mesh.visible = !flat;
    this.pieces!.get(`Flat_${corner}`)!.visible = flat;
  }

  /** Add the pieces to the car, hidden, wearing the car's own paint. */
  private takeApart(): Map<string, THREE.Object3D> {
    const { car, body } = this;
    const { wheels } = car.car;
    const materials = new Map(meshesOf(car.object).map((m) => [m.material.name, m.material]));
    const shadow = meshesOf(body)[0]!;
    const pieces = new Map<string, THREE.Object3D>();
    for (const corner of CORNERS) {
      const wheel = wheels[corner];
      this.wheelMeshes.set(corner, wheel instanceof THREE.Mesh ? [wheel] : [...wheel.children]);
      // Between the wheel, which the engine rolls, and the pivot that steers it.
      const hub = new THREE.Group();
      hub.name = `Hub_${corner}`;
      const parent = wheel.parent!;
      const place = new THREE.Group();
      place.position.copy(wheel.position);
      parent.add(place);
      place.add(hub);
      wheel.position.set(0, 0, 0);
      hub.add(wheel);
      this.hubs.set(corner, hub);
    }
    for (const [name, part] of this.parts) {
      const piece = part.clone(true);
      for (const mesh of meshesOf(piece)) {
        mesh.material = materials.get(mesh.material.name) ?? mesh.material;
        mesh.castShadow = shadow.castShadow;
        mesh.receiveShadow = shadow.receiveShadow;
      }
      piece.visible = false;
      (name.startsWith('Flat_') ? wheels[name.slice(5) as Corner] : body.parent!).add(piece);
      pieces.set(name, piece);
    }
    for (const mesh of car.plates.group.children) {
      if (mesh.name === 'Plate_nose') continue;
      mesh.updateMatrix();
      this.numbers.push({ mesh, matrix: mesh.matrix.clone() });
    }
    return pieces;
  }
}
