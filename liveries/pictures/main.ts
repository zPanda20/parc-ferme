/** Takes the pictures of the cars that the lobbies use. `render.mjs` opens this page and saves what `takePicture` returns. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareCar, RaceCar } from 'race-manager-3d-engine/render';
import highCar from '../../assets/cars/open-wheel.glb?inline';
import lowCar from '../../assets/cars/open-wheel-low.glb?inline';
import { CARS } from '../../assets/cars/openWheel';
import { setTyres } from '../../assets/cars/tyres';
import { drivers, startingTeams, teams } from '../../data/teams.json';
import type { Chassis } from '../../shared/carSetup';
import { LAYOUT } from '../layout';
import { findLivery, toLivery, wearLivery } from '../liveries';
import { SHOTS, type Shot } from './shots';

declare global {
  interface Window {
    pictures: { shots: { name: string; teams: string[] }[]; take(shot: string, team: string, chassis: Chassis): Promise<string> };
  }
}

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('canvas') as HTMLCanvasElement, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
async function load(chassis: Chassis, carData: string) {
  const bytes = Uint8Array.from(atob(carData.slice(carData.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const model = await new GLTFLoader().parseAsync(bytes.buffer, '');
  return prepareCar(model.scene, { ...CARS[chassis], layout: LAYOUT });
}
const templates = { 'high-downforce': await load('high-downforce', highCar), 'low-downforce': await load('low-downforce', lowCar) };

async function dress(teamId: string, chassis: Chassis, { car: pose, roughness, shine }: Shot, second = false): Promise<THREE.Object3D> {
  const team = teams.find((t) => t.id === teamId)!;
  const driver = drivers.find((d) => d.team === teamId && d.seat === (second ? 2 : 1))!;
  const car = new RaceCar(templates[chassis]);
  await wearLivery(car, toLivery(findLivery({ teamId, seat: driver.seat }), team.colours as [string, string]), driver.number);
  setTyres(car, 'soft');
  if (pose?.steer) car.steer(pose.steer);
  car.object.rotation.y = pose?.turn ?? 0;
  car.object.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.castShadow = part.receiveShadow = true;
    for (const material of [part.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      material.envMapIntensity = shine;
      if (!/tyre/i.test(material.name)) material.roughness = roughness;
    }
  });
  return car.object;
}

function reflections({ lamps, around }: Shot): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(around);
  for (const [at, size, colour, brightness] of lamps) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(brightness) }));
    lamp.position.set(...at);
    room.add(lamp);
  }
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.015).texture;
}

/** Evenly spread numbers from -0.5 to 0.5, the same every time (Halton). */
function spread(i: number, base: number): number {
  let result = 0;
  for (let f = 1 / base, n = i + 1; n > 0; n = Math.floor(n / base), f /= base) result += f * (n % base);
  return result - 0.5;
}

async function take(shotName: string, teamId: string, chassis: Chassis): Promise<string> {
  const shot = SHOTS[shotName]!;
  const [width, height] = shot.size;
  renderer.setSize(width, height, false);
  renderer.toneMappingExposure = shot.exposure ?? 1;
  const scene = new THREE.Scene();
  scene.environment = reflections(shot);
  if (shot.background) scene.background = new THREE.Color(shot.background);
  if (shot.fog) scene.fog = new THREE.Fog(...shot.fog);
  if (shot.grid) {
    for (const [i, team] of startingTeams.entries())
      for (const second of [false, true]) {
        const car = await dress(team, chassis, shot, second);
        car.position.set(second ? 1.9 : -1.9, 0, -8.4 * i - (second ? 4.2 : 0));
        scene.add(car);
      }
  } else scene.add(await dress(teamId, chassis, shot));

  const mirrored = new THREE.Group();
  if (shot.floor) {
    const { floor: of } = shot;
    const solid = !('shadow' in of);
    const material = solid
      ? new THREE.MeshStandardMaterial({ color: of.colour, roughness: of.roughness, envMapIntensity: of.shine, transparent: of.mirror < 1, opacity: of.mirror })
      : new THREE.ShadowMaterial({ opacity: of.shadow });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), material);
    floor.receiveShadow = true;
    scene.add(floor);
    if (solid && of.mirror < 1) {
      // The same car upside down under a floor that lets some of it through.
      mirrored.add(await dress(teamId, chassis, shot));
      mirrored.scale.y = -1;
      mirrored.traverse((part) => (part.castShadow = false));
      scene.add(mirrored);
    }
  }
  if (shot.wall) {
    const { colour, at, shine, turn = 0 } = shot.wall;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: colour, roughness: 1, envMapIntensity: shine }));
    wall.position.set(...at);
    wall.rotation.y = turn;
    wall.receiveShadow = true;
    scene.add(wall);
  }
  for (const [at, size] of shot.blinds ?? []) {
    const blind = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    blind.position.set(...at);
    blind.castShadow = true;
    scene.add(blind);
  }
  for (const { colour, brightness, angle, at, lookAt } of shot.spots ?? []) {
    const spot = new THREE.SpotLight(colour, brightness, 0, angle, 1, 1.2);
    spot.position.set(...at);
    spot.target.position.set(...lookAt);
    scene.add(spot, spot.target);
  }
  const reach = shot.shadowsTo ?? 6;
  const lights = shot.lights.map((of) => {
    const light = new THREE.DirectionalLight(of.colour, of.brightness);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.normalBias = 0.02;
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 80 });
    scene.add(light);
    return { light, of };
  });

  const { at, lookAt, fov = 20, flat, up } = shot.camera;
  const aspect = width / height;
  const camera = flat ? new THREE.OrthographicCamera(-flat * aspect, flat * aspect, flat, -flat, 0.1, 100) : new THREE.PerspectiveCamera(fov, aspect, 0.1, 300);
  camera.position.set(...at);
  if (up) camera.up.set(...up);
  camera.lookAt(...lookAt);

  const sum = new Float32Array(width * height * 4);
  const pixels = new Uint8Array(sum.length);
  const gl = renderer.getContext();
  for (let i = 0; i < shot.samples; i++) {
    for (const { light, of } of lights)
      light.position.set(of.at[0] + spread(i, 2) * of.soft * 2, of.at[1] + spread(i, 5) * of.soft, of.at[2] + spread(i, 3) * of.soft * 2);
    mirrored.position.set(spread(i, 3) * 0.03, spread(i, 2) * 0.03, 0);
    camera.setViewOffset(width, height, spread(i, 2), spread(i, 3), width, height);
    renderer.render(scene, camera);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (let k = 0; k < sum.length; k++) sum[k]! += pixels[k]!;
  }

  const picture = new ImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = ((height - 1 - y) * width + x) * 4; // WebGL counts from the bottom.
      const to = (y * width + x) * 4;
      const alpha = sum[from + 3]!;
      for (let c = 0; c < 3; c++) picture.data[to + c] = alpha ? (sum[from + c]! / alpha) * 255 : 0;
      picture.data[to + 3] = alpha / shot.samples;
    }
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d')!.putImageData(picture, 0, 0);
  return canvas.toDataURL('image/webp', 0.86);
}

const everyTeam = teams.map((t) => t.id);
window.pictures = { shots: Object.entries(SHOTS).map(([name, { grid }]) => ({ name, teams: grid ? ['start'] : everyTeam })), take };
