/** Every car on the track: a placeholder open-wheeler made of boxes, until the cars lane's models arrive. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { F, FRAME_STRIDE } from '../../../shared/race';

/** x, y, z of the middle, then width, height, length. Metres, front faces +Z. */
type Box = [number, number, number, number, number, number];

const BODY: Box[] = [
  [0, 0.42, 1.55, 0.42, 0.3, 2.0], // nose
  [0, 0.45, -0.3, 1.45, 0.42, 1.9], // sidepods
  [0, 0.8, -0.95, 0.5, 0.45, 1.7], // engine cover
  [0, 0.45, -1.8, 0.7, 0.35, 1.2],
];
const WINGS: Box[] = [
  [0, 0.2, 2.55, 1.95, 0.08, 0.5],
  [0, 1.0, -2.45, 1.35, 0.1, 0.45],
  [0.66, 0.75, -2.45, 0.06, 0.6, 0.6],
  [-0.66, 0.75, -2.45, 0.06, 0.6, 0.6],
];
const DARK: Box[] = [
  [0.8, 0.35, 1.75, 0.36, 0.7, 0.7],
  [-0.8, 0.35, 1.75, 0.36, 0.7, 0.7],
  [0.78, 0.36, -1.7, 0.44, 0.72, 0.72],
  [-0.78, 0.36, -1.7, 0.44, 0.72, 0.72],
  [0, 0.12, 0, 1.5, 0.1, 4.2], // floor
  [0, 0.75, 0.25, 0.5, 0.2, 0.8], // cockpit
];

const boxes = (list: Box[]) =>
  mergeGeometries(list.map(([x, y, z, w, h, l]) => new THREE.BoxGeometry(w, h, l).translate(x, y, z)));

export class CarField {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];

  /** Two colours per car, in entry order. */
  constructor(colours: readonly (readonly [string, string])[]) {
    const mesh = (parts: Box[], colour: (car: number) => string) => {
      const m = new THREE.InstancedMesh(boxes(parts), new THREE.MeshLambertMaterial(), colours.length);
      colours.forEach((_, car) => m.setColorAt(car, new THREE.Color(colour(car))));
      m.frustumCulled = false; // Its bounds would be those of the first frame.
      return m;
    };
    this.meshes = [
      mesh(BODY, (car) => colours[car]![0]),
      mesh(WINGS, (car) => colours[car]![1]),
      mesh(DARK, () => '#1b1c1f'),
    ];
    this.group.add(...this.meshes);
  }

  /** `scale` makes the cars bigger than life, for cameras that are far away. */
  update(frame: Float32Array, scale: number): void {
    const matrix = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);
    const [position, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale)];
    for (let car = 0; car < frame.length / FRAME_STRIDE; car++) {
      const o = car * FRAME_STRIDE;
      position.set(frame[o + F.x]!, frame[o + F.y]!, frame[o + F.z]!);
      turn.setFromAxisAngle(up, frame[o + F.yaw]!);
      matrix.compose(position, turn, size);
      for (const mesh of this.meshes) mesh.setMatrixAt(car, matrix);
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }
}
