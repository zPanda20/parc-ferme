/**
 * The stock cars: ten makes with badges, big race numbers, and a light version of each for when it is far from the
 * camera. The files come from the livery garage (assets/cars/README.md), made to be looked at one by one. Here
 * their parts are joined, so that 24 of them are as quick to draw as the open-wheel cars.
 */
import { loadCar, RaceCar, type CarTemplate } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STOCK_NUMBERS, STOCK_SPEC } from '../../../assets/cars/stockCar';
import type { GarageCar, StockLivery } from '../../../liveries/stock-car/cars';
import { numberMaterial, numberShape } from '../../../liveries/stock-car/garage/bigNumbers';
import { STOCK_LAYOUT } from '../../../liveries/stock-car/garage/stockWheel';
import { wearLivery } from '../../../liveries/liveries';

const files = import.meta.glob<string>('../../../assets/cars/stock-car/*.{glb,png}', { eager: true, query: '?url', import: 'default' });
const paintings = import.meta.glob<string>('../../../liveries/stock-car/paintings/*.webp', { eager: true, query: '?url', import: 'default' });

/** From this far (m) the light version will do, seen through a lens of FOV degrees. Through a longer lens it is further. */
const FAR = 60;
const FOV = 50;
/** Once a car has its light version, it has to come this much nearer to change back, or it would flicker. */
const BACK = 0.9;

type Detail = 'near' | 'far';

/** Everything that has no reason to be a piece of its own takes its colour from its corners, so that it can be one. */
const plain: Record<Detail, THREE.MeshStandardMaterial> = {
  near: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  // The windows lie millimetres above the paint, too little to tell apart from far away: this puts them in front.
  far: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
};

/** What a mesh is drawn with once it is joined to others. */
function jointMaterial(material: THREE.MeshStandardMaterial, detail: Detail): THREE.MeshStandardMaterial {
  if (material.name in STOCK_SPEC.livery) return material;
  if (detail === 'near') {
    if (material.name === 'Glass') return material;
    // The maker's words on the tyre say what tyres they are: tyres.ts looks for this name.
    if (material.name === 'Lettering') return Object.assign(material, { name: 'TyreMark' });
    if (material.name === 'TyreMark') return material;
  }
  return plain[detail];
}

/** Joins the meshes under `from` into one for each material, and puts those under `to`. */
function join(from: THREE.Object3D[], to: THREE.Object3D, detail: Detail): void {
  to.updateWorldMatrix(true, true);
  const inverse = to.matrixWorld.clone().invert();
  const pieces = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  const old: THREE.Mesh[] = [];
  for (const node of from)
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      old.push(o);
      const own = o.material as THREE.MeshStandardMaterial;
      const material = jointMaterial(own, detail);
      const geometry = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
      if (material === plain[detail]) {
        const { count } = geometry.getAttribute('position');
        geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => own.color.toArray()).flat()), 3));
      }
      pieces.set(material, [...(pieces.get(material) ?? []), geometry]);
    });
  for (const mesh of old) {
    // A node with a single material is a mesh itself, and has to stay for its name.
    if (from.includes(mesh)) mesh.geometry = new THREE.BufferGeometry();
    else mesh.removeFromParent();
  }
  for (const [material, geometries] of pieces) to.add(new THREE.Mesh(mergeGeometries(geometries), material));
}

/** The body, and each wheel by itself. Far away nobody sees the wheels turn: there they are part of the body. */
function simplify(root: THREE.Object3D, detail: Detail): void {
  const body = root.getObjectByName('Body')!;
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((id) => root.getObjectByName(`Wheel_${id}`)!);
  if (detail === 'far') return join([body, ...wheels], body, detail);
  join([body], body, detail);
  for (const wheel of wheels) join([wheel], wheel, detail);
}

async function addBadges({ root }: CarTemplate, { id, badge }: GarageCar): Promise<void> {
  const map = await new THREE.TextureLoader().loadAsync(files[`../../../assets/cars/stock-car/${id}-badge.png`]!);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const planes = badge.map(({ center, normal, width, height }) => {
    const plane = new THREE.Object3D();
    plane.position.set(...center);
    plane.lookAt(new THREE.Vector3(...center).add(new THREE.Vector3(...normal)));
    plane.updateMatrix();
    return new THREE.PlaneGeometry(width, height).applyMatrix4(plane.matrix);
  });
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  root.getObjectByName('Body')!.add(new THREE.Mesh(mergeGeometries(planes), material));
}

export type StockModel = Record<Detail, CarTemplate>;

export async function loadStockCar(car: GarageCar): Promise<StockModel> {
  const load = (detail: Detail) =>
    loadCar(files[`../../../assets/cars/stock-car/${car.id}${detail === 'far' ? '-far' : ''}.glb`]!, {
      ...STOCK_SPEC,
      layout: STOCK_LAYOUT,
      prepare: (root) => simplify(root, detail),
    });
  const [near, far] = await Promise.all([load('near'), load('far')]);
  // The car can race without them.
  await addBadges(near, car).catch((error: unknown) => console.warn(`${car.name}: its badge did not load.`, error));
  return { near, far };
}

/** Which version is shown goes by how big the car is in the picture. */
class Versions extends THREE.LOD {
  private isFar = false;

  constructor(
    private readonly near: THREE.Object3D,
    private readonly far: THREE.Object3D,
  ) {
    super();
    this.add(near, far);
    far.visible = false;
  }

  /** The renderer calls this before every picture. */
  override update(camera: THREE.Camera): void {
    const { fov = FOV } = camera as THREE.PerspectiveCamera;
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const distance = eye.distanceTo(new THREE.Vector3().setFromMatrixPosition(this.matrixWorld)) / this.matrixWorld.getMaxScaleOnAxis();
    const seenFrom = (distance * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.isFar = seenFrom > (this.isFar ? FAR * BACK : FAR);
    this.near.visible = !this.isFar;
    this.far.visible = this.isFar;
  }
}

export async function buildStockCar(model: StockModel, livery: StockLivery): Promise<RaceCar> {
  const image = paintings[`../../../liveries/stock-car/paintings/${livery.id}.webp`];
  if (!image) console.warn(`${livery.id}: its painting is missing, so it races in its two colours.`);
  const car = new RaceCar(model.near);
  const far = new RaceCar(model.far);
  const number = numberMaterial(livery.race, livery.number);
  for (const [one, template] of [
    [car, model.near],
    [far, model.far],
  ] as const) {
    await wearLivery(one, { image: image ?? null, paint: livery.colours[0], paint2: livery.colours[1] }, '');
    one.object.add(new THREE.Mesh(numberShape(template, STOCK_NUMBERS), number));
  }
  const near = new THREE.Group().add(...car.object.children);
  car.object.add(new Versions(near, far.object));
  const dispose = car.dispose.bind(car);
  car.dispose = () => {
    dispose();
    far.dispose();
    number.map.dispose();
    number.dispose();
  };
  return car;
}
