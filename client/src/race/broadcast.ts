/** The race in 3D: the engine's stage, cars, effects, cameras and TV director. */
import type { CarSample, TimelineBuffer, Track } from 'race-manager-3d-engine';
import { buildCameraSpots, LiveDirector, trackWorld, type CameraSpot, type Shot } from 'race-manager-3d-engine/director';
import {
  AdaptiveResolution,
  buildTrackModel,
  CameraRig,
  CarField,
  createStage,
  Effects,
  type RaceCar,
  type Stage,
} from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { h } from '../dom';
import { TV } from './directorConfig';
import { buildScenery, GRASS } from './scenery';

/** `tv` leaves the choice to the director. `circuit` shows all of it from above. */
export type View = 'tv' | 'chase' | 'heli' | 'top' | 'circuit';

/** Playback that moves more than this in one picture (s) has jumped. */
const JUMP = 1;
/** Cars are drawn this much bigger in the view of the whole circuit. */
const CIRCUIT_SCALE = 6;
/** Width of the timing tower and the map together, with their margins (CSS pixels). */
const SIDE_PANELS = 520;

export class Broadcast {
  readonly canvas = h('canvas', {});
  private readonly stage: Stage;
  private readonly fog: THREE.Scene['fog'];
  private readonly world = new THREE.Group();
  private readonly effects = new Effects();
  private readonly field: CarField;
  private readonly spots: CameraSpot[];
  private readonly rig: CameraRig;
  private readonly resolution: AdaptiveResolution;
  /** Needs a first picture to start from. */
  private director: LiveDirector | null = null;
  private shot: Shot | null = null;
  private view: View = 'tv';
  private lastTime = -Infinity;
  private disposed = false;

  /** @param mine the player's cars, which the director favours a little */
  constructor(
    private readonly track: Track,
    private readonly mine: readonly number[],
  ) {
    this.stage = createStage(this.canvas, track);
    this.fog = this.stage.scene.fog;
    this.stage.scene.traverse((o) => {
      // The engine's bias comes to a third of a metre, which makes cars as low as ours seem to float.
      if (o instanceof THREE.DirectionalLight) o.shadow.bias = -0.00005;
    });
    const scenery = buildScenery(track);
    this.world.add(buildTrackModel(track, { ground: GRASS }), scenery.group);
    this.stage.scene.add(this.world, this.effects.object);
    this.field = new CarField(this.stage.scene, this.effects, track);
    this.spots = buildCameraSpots(track, trackWorld(track, scenery.solids));
    // Our car is lower than the rally car these distances were made for.
    this.rig = new CameraRig(this.stage, track, this.spots, this.effects, { chase: 8, rear: 7 });
    this.resolution = new AdaptiveResolution(this.stage.renderer);
  }

  /** The cars, in entry order, once they have loaded. */
  setCars(cars: RaceCar[]): void {
    if (this.disposed) return cars.forEach((car) => car.dispose());
    this.field.setCars(cars);
    this.scaleCars();
  }

  setView(view: View): void {
    this.view = view;
    this.stage.scene.fog = view === 'circuit' ? null : this.fog;
    this.scaleCars();
    if (view === 'tv') this.shot = null; // Cut to whatever the director shows.
    else if (view !== 'circuit') this.rig.setMode(view);
  }

  private scaleCars(): void {
    for (const car of this.field.cars) car.object.scale.setScalar(this.view === 'circuit' ? CIRCUIT_SCALE : 1);
  }

  /**
   * Draws the race at `time`.
   * @param picked the car to stay with, or null to follow the action
   * @param leader who leads now
   * @param seconds real time since the last picture
   * @returns the car the picture is about
   */
  draw(race: TimelineBuffer, time: number, picked: number | null, leader: number, seconds: number): number {
    const { stage, field, rig, view } = this;
    this.resolution.frame(seconds * 1000);
    stage.resize();
    const passed = time - this.lastTime;
    this.lastTime = time;
    if (passed > JUMP) {
      if (field.cars.length > 0) field.preroll(race, time);
      rig.snap();
    } else field.update(race, time, passed);

    this.director ??= new LiveDirector(race, this.track, this.spots, [...this.mine], TV);
    // It always runs, so that going back to it finds it in the middle of a shot.
    const shot = this.director.update(time, seconds, picked);
    let car = picked ?? leader;
    if (view === 'circuit') this.aimAtCircuit();
    else {
      if (view === 'tv') {
        if (shot !== this.shot) rig.cutTo(shot.cam, shot.spot);
        this.shot = shot;
        car = picked ?? shot.car;
      }
      rig.update(race, time, car, seconds);
    }
    stage.renderer.render(stage.scene, stage.camera);
    return car;
  }

  /** Is the camera high enough for a label on every car? */
  get high(): boolean {
    if (this.view !== 'tv') return this.view === 'heli' || this.view === 'top';
    return this.shot?.cam === 'heli' || this.shot?.cam === 'top';
  }

  private aimAtCircuit(): void {
    const { camera } = this.stage;
    const [x0, z0, x1, z1] = this.track.bounds();
    camera.fov = 38;
    camera.updateProjectionMatrix();
    // Fill what the panels at the sides and the buttons at the bottom leave free.
    const { clientWidth, clientHeight } = this.canvas;
    const wide = Math.max(clientWidth - SIDE_PANELS, clientWidth / 2) / clientHeight;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const height = Math.max((z1 - z0) / 2 / tan / 0.8, (x1 - x0) / 2 / tan / wide) * 1.06;
    const centre = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    camera.up.set(0, 1, 0);
    camera.position.set(centre.x, height, centre.z + height * 0.18);
    camera.lookAt(centre);
    this.effects.setViewport(this.stage.heightPx(), camera.fov);
    this.stage.shadowAt(centre, 1);
  }

  /** Where a car is on the canvas, in CSS pixels, or null if it's out of the picture. */
  project(car: CarSample): { x: number; y: number } | null {
    const p = new THREE.Vector3(car.x, car.y + 1, car.z).project(this.stage.camera);
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  dispose(): void {
    this.disposed = true;
    this.field.setCars([]);
    this.world.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      (object.geometry as THREE.BufferGeometry).dispose();
      for (const material of [object.material].flat() as THREE.Material[]) material.dispose();
    });
    this.stage.renderer.dispose();
  }
}
