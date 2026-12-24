/** The livery preview: any livery, or a PNG that isn't in the game yet, on the real car with the engine's own shader. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type Livery, prepareCar, type PlateStyle, RaceCar } from 'race-manager-3d-engine/render';
import highParts from '../../assets/cars/open-wheel-parts.glb?inline';
import highCar from '../../assets/cars/open-wheel.glb?inline';
import lowParts from '../../assets/cars/open-wheel-low-parts.glb?inline';
import lowCar from '../../assets/cars/open-wheel-low.glb?inline';
import { type CarDamage, DamageView, type DamageLevel, type DamagePart, loadCarParts } from '../../assets/cars/damage';
import { CARS } from '../../assets/cars/openWheel';
import { type Compound, setTyres, TYRE_COLOURS } from '../../assets/cars/tyres';
import { teams } from '../../data/teams.json';
import type { Chassis } from '../../shared/carSetup';
import { LAYOUT } from '../layout';
import { LIVERIES, toLivery, wearLivery } from '../liveries';
import templateUrl from '../template/livery-template.png?url';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage');
const note = $('note');
const livery = $<HTMLSelectElement>('livery');
const [colour1, colour2, number] = [$<HTMLInputElement>('colour1'), $<HTMLInputElement>('colour2'), $<HTMLInputElement>('number')];
const plate = $<HTMLSelectElement>('plate');
$<HTMLImageElement>('template').src = templateUrl;

// The scene.
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('car'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9b4b8');
scene.fog = new THREE.Fog('#a9b4b8', 16, 45);
const sun = new THREE.DirectionalLight('#fff3dc', 2.6);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
const road = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5c5f66' }));
road.receiveShadow = true;
scene.add(sun, new THREE.HemisphereLight('#dfe9f5', '#6a6a60', 1.6), road);

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.4, 0);
controls.minDistance = 1.8;
controls.maxDistance = 20;
controls.maxPolarAngle = 1.52;
controls.enablePan = false;

/** Where the camera stands. The left is +X, as on the template. */
const VIEWS: Record<'Angle' | 'Left' | 'Right' | 'Front' | 'Rear' | 'Top', [number, number, number]> = {
  Angle: [3.6, 1.9, 5.6],
  Left: [8.4, 0.5, 0],
  Right: [-8.4, 0.5, 0],
  Front: [0, 0.9, 6.5],
  Rear: [0, 0.9, -6.5],
  Top: [-0.001, 8.6, 0], // The front to the right, like the template.
};
let view: keyof typeof VIEWS | null = 'Angle';

function look(): void {
  if (!view) return;
  const back = Math.max(1, 1.45 / camera.aspect); // Further away when the picture is narrow.
  camera.position.set(...VIEWS[view]).multiplyScalar(back);
  controls.update();
}
controls.addEventListener('start', () => (view = null));
new ResizeObserver(() => {
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  look();
}).observe(stage);

const spin = button('Turntable', () => {
  controls.autoRotate = !controls.autoRotate;
  if (controls.autoRotate) view = null;
  spin.setAttribute('aria-pressed', String(controls.autoRotate));
});
spin.setAttribute('aria-pressed', 'false');
for (const name of Object.keys(VIEWS) as (keyof typeof VIEWS)[]) {
  $('views').append(
    button(name, () => {
      view = name;
      if (controls.autoRotate) spin.click();
      view = name;
      look();
    }),
  );
}
$('views').append(spin);

function button(text: string, onclick: () => void): HTMLButtonElement {
  return Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick });
}

// The car, in both shapes. They wear the same, and one of them shows.
const OWN_FILE = 'file';
const PLAIN = 'plain';
let ownFile: string | null = null;
// The models are inside the page, not fetched, so that the built page also works where fetching isn't allowed.
const bytes = (data: string) => Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
async function build(chassis: Chassis, carData: string, partsData: string) {
  const model = await new GLTFLoader().parseAsync(bytes(carData), '');
  const car = new RaceCar(prepareCar(model.scene, { ...CARS[chassis], layout: LAYOUT }));
  car.object.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  scene.add(car.object);
  return { chassis, car, damage: new DamageView(car, await loadCarParts(bytes(partsData))) };
}
const both = await Promise.all([build('high-downforce', highCar, highParts), build('low-downforce', lowCar, lowParts)]);
const chassis = $<HTMLSelectElement>('chassis');
chassis.onchange = () => {
  for (const { chassis: shape, car } of both) car.object.visible = shape === chassis.value;
};
chassis.value = 'high-downforce';
chassis.onchange(new Event('change'));

for (const [value, text] of [[PLAIN, 'Team colours only'], ...LIVERIES.map((l) => [l.id, l.id])] as [string, string][]) livery.add(new Option(text, value));

async function paint(): Promise<void> {
  const entry = LIVERIES.find((l) => l.id === livery.value);
  const wanted: Livery = {
    image: livery.value === OWN_FILE ? ownFile : toLivery(entry, ['#888888', '#222222']).image,
    paint: colour1.value,
    paint2: colour2.value,
    number: { plate: plate.value as PlateStyle },
  };
  await Promise.all(both.map(({ car }) => wearLivery(car, wanted, number.value)));
}

livery.onchange = () => {
  const entry = LIVERIES.find((l) => l.id === livery.value);
  if (entry) {
    const { paint: a, paint2: b, number: style } = toLivery(entry, [colour1.value, colour2.value]);
    [colour1.value, colour2.value] = [a, b];
    const wanted = style?.plate ?? 'white';
    if (![...plate.options].some((o) => o.value === wanted)) plate.add(new Option(wanted, wanted));
    plate.value = wanted;
  }
  void paint();
};
for (const input of [colour1, colour2, number, plate]) input.oninput = () => void paint();

for (const { short, colours } of teams) {
  const choose = button(short, () => {
    [colour1.value, colour2.value] = colours as [string, string];
    void paint();
  });
  const chip = document.createElement('i');
  chip.style.background = `linear-gradient(${colours[0]} 60%, ${colours[1]} 60%)`;
  choose.prepend(chip);
  $('teams').append(choose);
}

const tyres = $<HTMLSelectElement>('tyres');
for (const compound of Object.keys(TYRE_COLOURS)) tyres.add(new Option(compound[0]!.toUpperCase() + compound.slice(1), compound, compound === 'medium'));
tyres.value = 'medium';
tyres.onchange = () => {
  for (const { car } of both) setTyres(car, tyres.value as Compound);
};

// Every click makes a part one step worse, and then whole again.
const PARTS: [text: string, part: DamagePart, looks: string[]][] = [
  ['Front wing, left', 'frontWingLeft', ['fine', 'bent', 'gone']],
  ['Front wing, right', 'frontWingRight', ['fine', 'bent', 'gone']],
  ['Rear wing', 'rearWing', ['fine', 'loose', 'gone']],
  ...(['FL', 'FR', 'RL', 'RR'] as const).flatMap((corner): typeof PARTS => {
    const text = { FL: 'front left', FR: 'front right', RL: 'rear left', RR: 'rear right' }[corner];
    return [
      [`Suspension, ${text}`, `suspension${corner}`, ['fine', 'bent', 'broken']],
      [`Tyre, ${text}`, `tyre${corner}`, ['fine', '', 'flat']], // A slow puncture doesn't show.
    ];
  }),
];
const broken: CarDamage = {};
function showDamage(): void {
  for (const { damage } of both) damage.show(broken);
}
const updates = PARTS.map(([text, part, looks]) => {
  const step = button('', () => {
    let next = ((broken[part] ?? 0) + 1) % 3;
    if (!looks[next]) next++;
    broken[part] = next as DamageLevel;
    update();
    showDamage();
  });
  const state = document.createElement('b');
  step.append(`${text}: `, state);
  const update = () => {
    state.textContent = looks[broken[part] ?? 0]!;
    step.classList.toggle('broken', (broken[part] ?? 0) > 0);
  };
  update();
  $('damage').append(step);
  return update;
});
$('damage').append(
  button('Repair everything', () => {
    for (const [, part] of PARTS) broken[part] = 0;
    for (const update of updates) update();
    showDamage();
  }),
);

// A PNG from outside.
async function useFile(file: File | undefined): Promise<void> {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const picture = new Image();
  picture.src = url;
  try {
    await picture.decode();
  } catch {
    URL.revokeObjectURL(url);
    note.textContent = `${file.name} isn't a picture this page can open. Use a PNG.`;
    return;
  }
  const fits = picture.naturalWidth === LAYOUT.width && picture.naturalHeight === LAYOUT.height;
  note.textContent = fits
    ? `Showing ${file.name}`
    : `${file.name} is ${picture.naturalWidth} × ${picture.naturalHeight}, not ${LAYOUT.width} × ${LAYOUT.height}, so it is stretched to fit.`;
  ownFile = url;
  if (![...livery.options].some((o) => o.value === OWN_FILE)) livery.add(new Option('Your PNG', OWN_FILE));
  livery.value = OWN_FILE;
  await paint();
}
const picker = $<HTMLInputElement>('file');
picker.onchange = () => {
  void useFile(picker.files?.[0]);
  picker.value = ''; // So that the same file can be chosen again after a change.
};
addEventListener('dragover', (e) => {
  e.preventDefault();
  document.body.classList.add('dragging');
});
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dragging');
});
addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  void useFile(e.dataTransfer?.files[0]);
});

[colour1.value, colour2.value] = teams[0]!.colours as [string, string];
livery.value = LIVERIES[0]?.id ?? PLAIN;
livery.onchange(new Event('change'));
note.textContent = 'Drag to turn, scroll or pinch to zoom';
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
