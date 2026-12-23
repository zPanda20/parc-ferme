/** Writes the car models: `npx tsx assets/cars/build/main.ts`. */
import { writeFileSync } from 'node:fs';
import { writeGlb } from './mesh';
import { MATERIALS, openWheelCar } from './openWheel';
import { breakableParts } from './openWheelParts';

for (const [file, nodes] of [
  ['open-wheel', openWheelCar('near')],
  ['open-wheel-far', openWheelCar('far')],
  ['open-wheel-parts', breakableParts()],
] as const) {
  const glb = writeGlb('OpenWheel', nodes, MATERIALS);
  writeFileSync(new URL(`../${file}.glb`, import.meta.url), glb);
  const triangles = nodes.reduce((n, { part }) => n + part.triangles, 0);
  console.log(`${file}.glb: ${triangles} triangles, ${Math.round(glb.length / 1024)} KB`);
}
