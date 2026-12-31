/** The race in 3D: the engine's stage, cars, effects, cameras and TV director. */
import { sampleCar, sampleChannel, type CarSample, type TimelineBuffer } from 'race-manager-3d-engine';
import { LiveDirector, type Shot } from 'race-manager-3d-engine/director';
import {
  AdaptiveResolution,
  CameraRig,
  CarField,
  createStage,
  type RaceCar,
  type Stage,
} from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { DamageView, type CarParts } from '../../../assets/cars/damage';
import { setTyres } from '../../../assets/cars/tyres';
import { DAMAGE_CHANNEL, decodeDamage } from '../../../shared/damage';
import { DAMP } from '../../../shared/weather';
import type { Listener } from '../audio/raceSound';
import { h } from '../dom';
import { TV } from './directorConfig';
import { lapBand } from './scenery';
import { tyreOf } from './tyreText';
import { eveningSky, towardsSun } from './trackside/sunset';
import { WeatherLook, WetEffects } from './weatherLook';
import { unload, type World } from './world';

/** `tv` leaves the choice to the director. `circuit` shows all of it from above. */
export type View = 'tv' | 'chase' | 'heli' | 'top' | 'circuit';

/** Playback that moves more than this in one picture (s) has jumped. */
const JUMP = 1;
/** The camera moves in steps of about this long (s). */
const CAMERA_STEP = 1 / 120;
const CIRCUIT_FOV = 38;
/** In the view of the whole circuit, cars and the road are drawn bigger: this much for each metre the camera is up. */
const CIRCUIT_CARS = 1 / 250;
const CIRCUIT_ROAD = 1 / 90;
/** Width of the timing tower and the map together, with their margins (CSS pixels). */
const SIDE_PANELS = 520;
/** Seconds in which the roof of a tunnel fades, and how much of it is left then. */
const ROOF_FADE = 0.35;
const ROOF_LEFT = 0.12;
/** A sun this low hardly lights the ground, so it has to shine harder than the engine's. */
const EVENING_SUN = 4.6;
/** How much brighter the sky's own light is then, so that cars in the long shadows can still be seen. */
const EVENING_SHADE = 1.35;

export class Broadcast {
  readonly canvas = h('canvas', {});
  private readonly stage: Stage;
  private readonly fog: THREE.Scene['fog'];
  /** How near and far the camera sees, except from high above the whole circuit. */
  private readonly reach: [near: number, far: number];
  private readonly effects = new WetEffects();
  private readonly field: CarField;
  /** What is broken on each car, in entry order. */
  private damage: DamageView[] = [];
  private readonly rig: CameraRig;
  private readonly resolution: AdaptiveResolution;
  /** Needs a first picture to start from. */
  private director: LiveDirector | null = null;
  private shot: Shot | null = null;
  /** The view or shot that the roof of a tunnel was last drawn for: at a cut it doesn't fade. */
  private lastRoofView: Shot | View | null = null;
  private view: View = 'tv';
  /** The road in the view of the whole circuit, made when it is first needed. */
  private band: THREE.Mesh | null = null;
  private readonly weather: WeatherLook;
  /** How hard it rains and how much water is on the road: what the picture moves towards. */
  private sky = { rain: 0, water: 0 };
  private lastTime = -Infinity;
  private disposed = false;

  /** @param mine the player's cars, which the director favours a little */
  constructor(
    private readonly world: World,
    private readonly mine: readonly number[],
  ) {
    const { track, scene, spots, palette, evening, night, haze } = world;
    this.stage = createStage(this.canvas, track, {
      sky: palette.sky,
      ground: palette.bounce,
      ...(evening && { sun: evening.sun, sunFrom: towardsSun(evening) }),
      // Lamps shine from overhead.
      ...(night && { sun: night.lamps, sunFrom: [0.12, 1, 0.08] as [number, number, number] }),
    });
    this.fog = this.stage.scene.fog;
    if (haze) [(this.fog as THREE.Fog).near, (this.fog as THREE.Fog).far] = haze;
    this.reach = [this.stage.camera.near, this.stage.camera.far];
    this.stage.scene.traverse((o) => {
      // The engine's bias comes to a third of a metre, which makes cars as low as ours seem to float.
      if (o instanceof THREE.DirectionalLight) {
        o.shadow.bias = -0.00005;
        if (evening) o.intensity = EVENING_SUN;
        if (night) o.intensity = night.strength;
      }
      // What the sun doesn't reach is lit by the blue overhead.
      if (night && o instanceof THREE.HemisphereLight) {
        o.color.set(night.fill);
        o.intensity = night.fillStrength;
      }
      if (evening && o instanceof THREE.HemisphereLight) {
        o.color.set(evening.high).lerp(new THREE.Color('#ffffff'), 0.45);
        o.intensity *= EVENING_SHADE;
      }
    });
    this.stage.scene.add(scene, this.effects.object);
    this.weather = new WeatherLook(this.stage, scene, evening ? eveningSky(evening, palette.sky) : null, night?.clouds);
    this.field = new CarField(this.stage.scene, this.effects, track);
    // Our car is lower than the rally car these distances were made for.
    this.rig = new CameraRig(this.stage, track, spots, this.effects, { chase: 8, rear: 7 });
    this.resolution = new AdaptiveResolution(this.stage.renderer);
  }

  /** The cars, in entry order, once they have loaded. `parts`: the pieces of each one for when it breaks, if there are any. */
  setCars(cars: RaceCar[], parts: readonly CarParts[] | null): void {
    if (this.disposed) return cars.forEach((car) => car.dispose());
    this.field.setCars(cars);
    this.damage = parts ? cars.map((car, i) => new DamageView(car, parts[i]!)) : [];
    this.scaleCars();
  }

  setWeather(sky: { rain: number; water: number }): void {
    this.sky = sky;
  }

  setView(view: View): void {
    this.view = view;
    this.stage.scene.fog = view === 'circuit' ? null : this.fog;
    if (view !== 'circuit') this.setReach(this.reach);
    else if (!this.band) {
      const { track, scene } = this.world;
      scene.add((this.band = lapBand(track, Math.max(track.paths.main.width, this.circuitHeight() * CIRCUIT_ROAD))));
    }
    if (this.band) this.band.visible = view === 'circuit';
    // From high up nothing may hide the lap, and the wide band would sink into a hillside.
    for (const name of ['Land', 'Ground']) {
      const { material } = this.world.scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      material.depthWrite = view !== 'circuit';
    }
    // Too small to see from there, and every bit of it would be in the picture.
    this.world.scene.traverse((o) => {
      if (o.name === 'Crowd' || o.name === 'City') o.visible = view !== 'circuit';
    });
    this.world.horizon.visible = view !== 'circuit';
    for (const over of this.world.roof?.over ?? []) over.visible = view !== 'circuit';
    this.scaleCars();
    if (view === 'tv') this.shot = null; // Cut to whatever the director shows.
    else if (view !== 'circuit') this.rig.setMode(view);
  }

  private setReach([near, far]: [near: number, far: number]): void {
    Object.assign(this.stage.camera, { near, far }).updateProjectionMatrix();
  }

  private scaleCars(): void {
    const scale = this.view === 'circuit' ? Math.max(1, this.circuitHeight() * CIRCUIT_CARS) : 1;
    for (const car of this.field.cars) car.object.scale.setScalar(scale);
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
    } else if (field.cars.length > 0) {
      // The engine throws sparks between two cars that touch, so it has to have them.
      field.update(race, time, passed);
    }

    field.cars.forEach((car, i) => setTyres(car, tyreOf(race, time, i)));
    this.damage.forEach((view, i) => view.show(decodeDamage(sampleChannel(race, time, i, DAMAGE_CHANNEL))));

    this.director ??= new LiveDirector(race, this.world.track, this.world.spots, [...this.mine], TV);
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
      const { floors } = this.world;
      if (floors) {
        const { y } = sampleCar(race, time, car);
        const flying = (view === 'tv' ? shot.cam : view) === 'heli';
        stage.groundAt = flying ? (x, z) => floors.floorUnderHelicopter(x, z, y) : floors.floorAt;
      }
      this.moveCamera(race, time, car, passed, seconds);
    }
    this.seeThroughRoof(race, time, car, seconds);
    const { x, y, z } = stage.camera.position;
    this.weather.update(this.sky.rain, this.sky.water, passed, seconds, view === 'circuit', this.world.roof?.indoors?.(x, y, z));
    this.weather.fade(this.world.horizon);
    const { water } = this.weather.now;
    this.effects.water = water;
    field.wetness = water < DAMP ? 'dry' : 'wet';
    stage.renderer.render(stage.scene, stage.camera);
    return car;
  }

  /**
   * In small steps, along the way the car went since the last picture. How far a camera trails a fast car depends
   * on the size of its steps, so in one step it would lurch at every picture that comes late.
   */
  private moveCamera(race: TimelineBuffer, time: number, car: number, passed: number, seconds: number): void {
    const steps = passed > 0 && passed <= JUMP ? Math.max(1, Math.round(seconds / CAMERA_STEP)) : 1;
    for (let left = steps - 1; left > 0; left--) this.rig.update(race, time - (passed * left) / steps, car, seconds / steps);
    this.rig.update(race, time, car, seconds / steps);
  }

  /** From above, the roof of a tunnel or a road over the lap would hide the car the picture is about. */
  private seeThroughRoof(race: TimelineBuffer, time: number, car: number, seconds: number): void {
    const { roof } = this.world;
    if (!roof) return;
    const { x, y, z } = sampleCar(race, time, car);
    const { position } = this.stage.camera;
    const hidden = position.y > y + 5 && roof.covers(x, z) && !roof.indoors?.(position.x, position.y, position.z);
    const cut = this.lastRoofView !== (this.lastRoofView = this.view === 'tv' ? this.shot : this.view);
    const share = cut ? 1 : 1 - Math.exp(-seconds / ROOF_FADE);
    for (const { material } of roof.over) {
      material.opacity += ((hidden ? ROOF_LEFT : 1) - material.opacity) * share;
      const solid = material.opacity > 0.99;
      if (material.transparent !== solid) continue;
      material.transparent = !solid;
      material.depthWrite = solid;
      material.needsUpdate = true;
    }
  }

  /** Is the camera high enough for a label on every car? */
  get high(): boolean {
    if (this.view !== 'tv') return this.view === 'heli' || this.view === 'top';
    return this.shot?.cam === 'heli' || this.shot?.cam === 'top';
  }

  /** Where the camera is: that is where the race is heard from. */
  get ear(): Listener {
    const { position, fov, matrixWorld } = this.stage.camera;
    const [x, y, z] = position.toArray();
    // A camera looks along its own -Z.
    return { x, y, z, fx: -matrixWorld.elements[8]!, fz: -matrixWorld.elements[10]!, fov };
  }

  /** How far up the camera has to be to see the whole circuit. */
  private circuitHeight(): number {
    const [x0, z0, x1, z1] = this.world.track.bounds();
    // Fill what the panels at the sides and the buttons at the bottom leave free.
    const { clientWidth, clientHeight } = this.canvas;
    const wide = Math.max(clientWidth - SIDE_PANELS, clientWidth / 2) / clientHeight;
    const tan = Math.tan(THREE.MathUtils.degToRad(CIRCUIT_FOV / 2));
    return Math.max((z1 - z0) / 2 / tan / 0.8, (x1 - x0) / 2 / tan / wide) * 1.06;
  }

  private aimAtCircuit(): void {
    const { camera } = this.stage;
    const [x0, z0, x1, z1] = this.world.track.bounds();
    const height = this.circuitHeight();
    camera.fov = CIRCUIT_FOV;
    this.setReach([height / 10, height * 3]);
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
    this.setView('tv'); // The next race here gets the same world.
    this.field.setCars([]);
    this.damage = [];
    this.band?.removeFromParent();
    this.band?.geometry.dispose();
    this.weather.dispose();
    unload(this.world);
    this.stage.renderer.dispose();
  }
}
