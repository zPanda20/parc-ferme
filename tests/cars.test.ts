import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { writeGlb } from '../assets/cars/build/mesh';
import { MATERIALS, openWheelCar } from '../assets/cars/build/openWheel';
import { breakableParts } from '../assets/cars/build/openWheelParts';
import { CARS, LIVERY_BOX, MODEL_FILES } from '../assets/cars/openWheel';
import { CHASSIS } from '../shared/carSetup';

const MODELS = [
  { chassis: 'high-downforce', file: 'open-wheel.glb', detail: 'near', most: 3500 },
  { chassis: 'high-downforce', file: 'open-wheel-far.glb', detail: 'far', most: 700 },
  { chassis: 'low-downforce', file: 'open-wheel-low.glb', detail: 'near', most: 3500 },
  { chassis: 'low-downforce', file: 'open-wheel-low-far.glb', detail: 'far', most: 700 },
] as const;

test.each(MODELS)('$file is up to date and within its triangle budget', ({ chassis, file, detail, most }) => {
  const nodes = openWheelCar(chassis, detail);
  const saved = readFileSync(new URL(`../assets/cars/${file}`, import.meta.url));
  // If this fails: npx tsx assets/cars/build/main.ts
  expect(Buffer.from(writeGlb('OpenWheel', nodes, MATERIALS)).equals(saved)).toBe(true);
  expect(nodes.reduce((n, { part }) => n + part.triangles, 0)).toBeLessThanOrEqual(most);
});

test.each(MODELS)('$file follows the car checklist', ({ chassis, detail }) => {
  const nodes = openWheelCar(chassis, detail);
  expect(nodes.map((n) => n.name)).toEqual(['Body', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']);
  const [body, ...wheels] = nodes;
  expect(body!.at).toBeUndefined(); // The livery is projected in the body's own space.
  for (const material of Object.keys(CARS[chassis].livery)) expect(body!.part.faces.has(material)).toBe(true);

  const points = nodes.flatMap(({ part, at = [0, 0, 0] }) =>
    [...part.faces.values()].flatMap(({ positions }) => {
      const out: number[][] = [];
      for (let i = 0; i < positions.length; i += 3) out.push([0, 1, 2].map((k) => positions[i + k]! + at[k]!));
      return out;
    }),
  );
  const range = (axis: number) => [Math.min(...points.map((p) => p[axis]!)), Math.max(...points.map((p) => p[axis]!))] as const;
  const [[left, right], [ground, top], [back, front]] = [range(0), range(1), range(2)];
  expect(ground).toBeCloseTo(0, 1);
  expect(left + right).toBeCloseTo(0, 5);
  expect(front + back).toBeCloseTo(0, 1);
  expect(right - left).toBeLessThanOrEqual(LIVERY_BOX.width);
  expect(top).toBeLessThanOrEqual(LIVERY_BOX.height);
  expect(front - back).toBeLessThanOrEqual(LIVERY_BOX.length);

  // The left is +X and the front is +Z.
  expect(wheels.map((w) => [Math.sign(w.at![0]), Math.sign(w.at![2])])).toEqual([[1, 1], [-1, 1], [1, -1], [-1, -1]]);
});

test.each(CHASSIS)('the pieces of a damaged %s car are up to date, and lie where they are on the whole car', (chassis) => {
  const pieces = breakableParts(chassis);
  const saved = readFileSync(new URL(`../assets/cars/${MODEL_FILES[chassis]}-parts.glb`, import.meta.url));
  // If this fails: npx tsx assets/cars/build/main.ts
  expect(Buffer.from(writeGlb('OpenWheel', pieces, MATERIALS)).equals(saved)).toBe(true);

  // The paint is projected by position, so a piece drawn anywhere else would lose its livery.
  const reach = (nodes: typeof pieces, material: string) => {
    const found = nodes.flatMap(({ part }) => part.faces.get(material)?.positions ?? []);
    return [0, 1, 2].flatMap((axis) => {
      const along = found.filter((_, i) => i % 3 === axis);
      return [Math.min(...along), Math.max(...along)];
    });
  };
  const body = openWheelCar(chassis, 'near').filter((n) => n.name === 'Body');
  const rest = pieces.filter((n) => !n.name.startsWith('Flat_'));
  for (const { at } of rest) expect(at).toBeUndefined();
  for (const material of Object.keys(CARS[chassis].livery)) {
    const whole = reach(body, material);
    reach(rest, material).forEach((edge, i) => expect(edge).toBeCloseTo(whole[i]!, 3));
  }
});

test('both chassis have their wheels and their ends in the same places, so that they race as the same size', () => {
  const [high, low] = CHASSIS.map((chassis) => openWheelCar(chassis, 'near')) as [ReturnType<typeof openWheelCar>, ReturnType<typeof openWheelCar>];
  expect(low.slice(1).map((n) => n.at)).toEqual(high.slice(1).map((n) => n.at));
  const ends = (nodes: typeof high) => {
    const along = [...nodes[0]!.part.faces.values()].flatMap(({ positions }) => positions.filter((_, i) => i % 3 === 2));
    return [Math.min(...along), Math.max(...along)];
  };
  const width = (nodes: typeof high) => Math.max(...nodes[0]!.part.faces.get('Paint')!.positions.filter((_, i) => i % 3 === 0));
  expect(width(low)).toBeCloseTo(width(high), 1); // The front wing.
  ends(low).forEach((end, i) => expect(end).toBeCloseTo(ends(high)[i]!, 2));
});
