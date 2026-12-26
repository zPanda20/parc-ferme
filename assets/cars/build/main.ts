/** Writes the car models: `npx tsx assets/cars/build/main.ts`. */
import { writeFileSync } from 'node:fs';
import type { Chassis } from '../../../shared/carSetup';
import { MODEL_FILES } from '../openWheel';
import { type CarNode, writeGlb } from './mesh';
import { MATERIALS, openWheelCar } from './openWheel';
import { breakableParts } from './openWheelParts';
import { STOCK_MODEL } from '../stockCar';
import { STOCK_MATERIALS, stockCar } from './stockCar';

function save(name: string, nodes: readonly CarNode[], glb: Uint8Array): void {
  writeFileSync(new URL(`../${name}.glb`, import.meta.url), glb);
  const triangles = nodes.reduce((n, { part }) => n + part.triangles, 0);
  console.log(`${name}.glb: ${triangles} triangles, ${Math.round(glb.length / 1024)} KB`);
}

for (const [chassis, file] of Object.entries(MODEL_FILES) as [Chassis, string][]) {
  for (const [name, nodes] of [
    [file, openWheelCar(chassis, 'near')],
    [`${file}-far`, openWheelCar(chassis, 'far')],
    [`${file}-parts`, breakableParts(chassis)],
  ] as const) {
    save(name, nodes, writeGlb('OpenWheel', nodes, MATERIALS));
  }
}
const stock = stockCar();
save(STOCK_MODEL, stock, writeGlb('StockCar', stock, STOCK_MATERIALS));
