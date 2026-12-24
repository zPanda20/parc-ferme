/** Writes the car models: `npx tsx assets/cars/build/main.ts`. */
import { writeFileSync } from 'node:fs';
import type { Chassis } from '../../../shared/carSetup';
import { MODEL_FILES } from '../openWheel';
import { writeGlb } from './mesh';
import { MATERIALS, openWheelCar } from './openWheel';
import { breakableParts } from './openWheelParts';

for (const [chassis, file] of Object.entries(MODEL_FILES) as [Chassis, string][]) {
  for (const [name, nodes] of [
    [file, openWheelCar(chassis, 'near')],
    [`${file}-far`, openWheelCar(chassis, 'far')],
    [`${file}-parts`, breakableParts(chassis)],
  ] as const) {
    const glb = writeGlb('OpenWheel', nodes, MATERIALS);
    writeFileSync(new URL(`../${name}.glb`, import.meta.url), glb);
    const triangles = nodes.reduce((n, { part }) => n + part.triangles, 0);
    console.log(`${name}.glb: ${triangles} triangles, ${Math.round(glb.length / 1024)} KB`);
  }
}
