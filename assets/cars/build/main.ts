/** Writes the car models: `npx tsx assets/cars/build/main.ts`. */
import { writeFileSync } from 'node:fs';
import { writeGlb } from './mesh';
import { MATERIALS, openWheelCar } from './openWheel';

for (const [file, detail] of [['open-wheel', 'near'], ['open-wheel-far', 'far']] as const) {
  const nodes = openWheelCar(detail);
  const glb = writeGlb('OpenWheel', nodes, MATERIALS);
  writeFileSync(new URL(`../${file}.glb`, import.meta.url), glb);
  const triangles = nodes.reduce((n, { part }) => n + part.triangles, 0);
  console.log(`${file}.glb: ${triangles} triangles, ${Math.round(glb.length / 1024)} KB`);
}
