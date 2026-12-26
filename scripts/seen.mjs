/**
 * Finds which roads, parked cars and trees around a speedway the racing cameras ever show, and writes that to
 * tracks/source/<id>-seen.json. tracks/source/grounds.py then leaves out the rest. It drives the real chase, rear,
 * helicopter, overhead and fixed TV cameras round a lap, draws every thing in a colour of its own, and counts pixels.
 *
 *   python3 tracks/source/grounds.py --all talladega-oval   # everything back in first
 *   npx vite --port 5199 &
 *   node scripts/seen.mjs talladega-oval                    # about a minute; needs Playwright, which isn't in package.json
 *   python3 tracks/source/grounds.py talladega-oval
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { F } from 'race-manager-3d-engine';

const { chromium } = createRequire(import.meta.url)('playwright');
/** Fewer pixels than this in a picture of 900 x 430 is a speck. */
const SPECK = 8;
/** Squares for what lies on the ground, and for trees (m). */
const LOW = 20;
const HIGH = 10;

/** Runs in the page. Gives back [kind, x, z, most pixels in one picture] for each triangle or parked car. */
async function measure({ id, F }) {
  const loaded = (name) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(`/deps/${name}.js`)));
  const [THREE, { CameraRig }, { spotScore }] = await Promise.all(['three', 'race-manager-3d-engine_render', 'race-manager-3d-engine_director'].map(loaded));
  const { worldFor } = await import('/src/race/world.ts');
  const { track, scene, spots } = worldFor(id);
  const [WIDE, TALL, SPEED, STEP] = [900, 430, 88, 0.05];

  const material = (instanced, lifted) =>
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      polygonOffset: lifted,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: `attribute float item; varying float v; void main() { v = item; gl_Position = projectionMatrix * modelViewMatrix * ${instanced ? 'instanceMatrix * ' : ''}vec4(position, 1.); }`,
      fragmentShader: 'varying float v; void main() { float i = floor(v + .5); gl_FragColor = vec4(mod(i, 256.), mod(floor(i / 256.), 256.), floor(i / 65536.), 255.) / 255.; }',
    });
  // Without the attribute it is 0: something that only hides what is behind it.
  const [plain, plainCopies] = [material(false, false), material(true, false)];
  const items = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.geometry) return;
    if (o.name === 'Horizon' || o.name === 'Fence') return void (o.visible = false);
    if (o.isInstancedMesh && o.name === 'Parked') {
      const numbers = new Float32Array(o.count);
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        numbers[i] = items.push([o.name, m.elements[12], m.elements[14], 0]);
      }
      o.geometry = o.geometry.clone().setAttribute('item', new THREE.InstancedBufferAttribute(numbers, 1));
      o.material = material(true, false);
    } else if ((o.name === 'Streets' || o.name === 'Trees') && !o.geometry.index) {
      const p = o.geometry.attributes.position;
      const numbers = new Float32Array(p.count);
      const middle = (get, i) => (get.call(p, i) + get.call(p, i + 1) + get.call(p, i + 2)) / 3;
      for (let i = 0; i < p.count; i += 3) numbers.fill(items.push([o.name, middle(p.getX, i), middle(p.getZ, i), 0]), i, i + 3);
      o.geometry.setAttribute('item', new THREE.BufferAttribute(numbers, 1));
      o.material = material(false, o.name === 'Streets');
    } else o.material = o.isInstancedMesh ? plainCopies : plain;
  });

  const renderer = new THREE.WebGLRenderer();
  const target = new THREE.WebGLRenderTarget(WIDE, TALL);
  const camera = new THREE.PerspectiveCamera(50, WIDE / TALL, 0.3, 6000);
  const pixels = new Uint8Array(WIDE * TALL * 4);
  let pictures = 0;
  const shoot = () => {
    pictures++;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 1);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, WIDE, TALL, pixels);
    const count = new Map();
    for (let i = 0; i < pixels.length; i += 4) {
      const item = pixels[i] | (pixels[i + 1] << 8) | (pixels[i + 2] << 16);
      if (item) count.set(item, (count.get(item) ?? 0) + 1);
    }
    for (const [item, n] of count) items[item - 1][3] = Math.max(items[item - 1][3], n);
  };

  /** Cars a fixed way apart, once along a road, `across` of the way from its middle to its edge. */
  const drive = (route, across, gaps) => {
    const path = track.paths[route];
    const frameCount = Math.floor(path.length / SPEED / STEP);
    const stride = 20;
    const frames = new Float32Array(frameCount * gaps.length * stride);
    for (let i = 0; i < frameCount; i++)
      gaps.forEach((gap, car) => {
        const s = i * STEP * SPEED + gap;
        const at = path.closed ? path.wrap(s) : Math.max(0, Math.min(path.length - 1, s));
        const [x, z] = path.pointAt(at, across * path.halfAt(at));
        const { tx, tz } = path.sample(at);
        const o = (i * gaps.length + car) * stride;
        Object.entries({ x, y: track.heightOn(route, at, x, z), z, yaw: Math.atan2(tx, tz), speed: SPEED, progress: s }).forEach(([key, v]) => (frames[o + F[key]] = v));
      });
    return { carCount: gaps.length, stride, frameDt: STEP, frameCount, frames, events: [], results: [], channels: [] };
  };
  const rig = new CameraRig({ camera, groundAt: (x, z) => track.heightAt(x, z), heightPx: () => 1080 }, track, spots, null, { chase: 8, rear: 7 });
  const ride = (mode, race, every) => {
    rig.setMode(mode);
    for (let i = 0; i < race.frameCount; i++) {
      rig.update(race, i * STEP, 0, STEP);
      if (i % every === 0) shoot();
    }
  };
  for (const across of [-0.6, 0.6]) {
    const alone = drive('main', across, [0]);
    for (const mode of ['chase', 'rear', 'heli', 'top']) ride(mode, alone, 5);
    // With cars near it, the helicopter flies higher.
    ride('heli', drive('main', across, [0, -27, 26]), 5);
  }
  if (track.paths.pit) ride('chase', drive('pit', 0, [0]), 4);
  const race = drive('main', 0, [0]);
  for (const spot of spots) {
    let on = false;
    for (let i = 0; i < race.frameCount; i++) {
      const [x, y, z, yaw] = race.frames.subarray(i * race.stride);
      const sees = Math.hypot(x - spot.x, z - spot.z) < 260 && spotScore(track, spot, { x, y, z, yaw, speed: SPEED, route: 0, progress: i * STEP * SPEED, flags: 0 }) > 0;
      if (sees && !on) rig.cutTo(['pit', 'start', 'jump'].includes(spot.kind) ? spot.kind : 'trackside', spot);
      on = sees;
      if (!on) continue;
      rig.update(race, i * STEP, 0, STEP);
      if (i % 4 === 0) shoot();
    }
  }
  return { items, pictures };
}

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const id of process.argv.slice(2)) {
  const page = await browser.newPage();
  await page.goto('http://localhost:5199/?offline=1');
  await page.waitForSelector('#track');
  const { items, pictures } = await page.evaluate(measure, { id, F });
  await page.close();
  const squares = (kinds, size) => {
    const seen = items.filter(([kind, , , most]) => kinds.includes(kind) && most >= SPECK);
    return [...new Set(seen.map(([, x, z]) => `${Math.floor(x / size)},${Math.floor(z / size)}`))].map((at) => at.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  const [low, high] = [squares(['Streets', 'Parked'], LOW), squares(['Trees'], HIGH)];
  const notes = `Made by scripts/seen.mjs: squares where a racing camera shows a road or something parked (low, ${LOW} m) or a tree (high, ${HIGH} m). x and z of the lowest corner, in squares.`;
  writeFileSync(`tracks/source/${id}-seen.json`, `{"notes":${JSON.stringify(notes)},\n"low":${JSON.stringify(low.flat())},\n"high":${JSON.stringify(high.flat())}}\n`);
  console.log(`${id}: ${pictures} pictures, ${low.length} squares with roads or cars, ${high.length} with trees`);
}
await browser.close();
