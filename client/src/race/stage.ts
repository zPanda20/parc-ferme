/** The 3D picture: circuit, cars and a camera that looks down from above. */
import * as THREE from 'three';
import { F, FRAME_STRIDE } from '../../../shared/race';
import type { Centreline } from '../../../shared/track';
import { CarField } from './carField';
import { trackScene } from './trackScene';

/** The whole circuit, or following one car. */
export type Shot = 'circuit' | 'follow';

const FOLLOW_OFFSET = new THREE.Vector3(0, 78, 52);
/** How quickly the camera settles on a new car, per second. */
const SETTLE = 5;

export class Stage {
  readonly canvas: HTMLCanvasElement;
  shot: Shot = 'follow';
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 5, 6000);
  private readonly cars: CarField;
  private readonly bounds: THREE.Box3;
  /** From the followed car to where the camera looks. Shrinks to nothing after a change of car. */
  private readonly lag = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private followed = -1;

  constructor(line: Centreline, width: number, colours: readonly (readonly [string, string])[]) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.canvas = this.renderer.domElement;
    this.scene.background = new THREE.Color('#66794f');
    const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
    sun.position.set(-300, 500, 200);
    this.scene.add(sun, new THREE.HemisphereLight('#dfe9f5', '#5a6247', 1.5));
    this.cars = new CarField(colours);
    this.scene.add(trackScene(line, width), this.cars.group);
    this.bounds = new THREE.Box3(
      new THREE.Vector3(Math.min(...line.xs), 0, Math.min(...line.zs)),
      new THREE.Vector3(Math.max(...line.xs), 0, Math.max(...line.zs)),
    );
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  render(frame: Float32Array, follow: number, seconds: number): void {
    if (this.shot === 'circuit') this.lookAtCircuit();
    else this.lookAtCar(frame, follow, seconds);
    this.cars.update(frame, this.shot === 'circuit' ? 3.2 : 1);
    this.renderer.render(this.scene, this.camera);
  }

  private lookAtCar(frame: Float32Array, car: number, seconds: number): void {
    const o = car * FRAME_STRIDE;
    const now = new THREE.Vector3(frame[o + F.x], frame[o + F.y], frame[o + F.z]);
    if (this.followed !== car) {
      this.lag.subVectors(this.target, now);
      if (this.followed < 0 || this.lag.length() > 400) this.lag.set(0, 0, 0);
      this.followed = car;
    }
    this.lag.multiplyScalar(Math.exp(-SETTLE * seconds));
    this.target.addVectors(now, this.lag);
    this.camera.position.addVectors(this.target, FOLLOW_OFFSET);
    this.camera.lookAt(this.target);
  }

  private lookAtCircuit(): void {
    const centre = this.bounds.getCenter(new THREE.Vector3());
    const size = this.bounds.getSize(new THREE.Vector3());
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const height = Math.max(size.z / 2 / tan, size.x / 2 / tan / this.camera.aspect) * 1.2;
    this.camera.position.set(centre.x, height, centre.z + height * 0.18);
    this.camera.lookAt(centre);
    this.followed = -1;
  }

  /** Where a car is on the canvas, in CSS pixels, or null if it's out of the picture. */
  project(frame: Float32Array, car: number): { x: number; y: number } | null {
    const o = car * FRAME_STRIDE;
    const p = new THREE.Vector3(frame[o + F.x], 1, frame[o + F.z]).project(this.camera);
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  dispose(): void {
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      (object.geometry as THREE.BufferGeometry).dispose();
      for (const material of [object.material].flat() as THREE.Material[]) material.dispose();
    });
    this.renderer.dispose();
  }
}
