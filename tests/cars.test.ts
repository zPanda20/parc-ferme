import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { writeGlb } from '../assets/cars/build/mesh';
import { MATERIALS, openWheelCar } from '../assets/cars/build/openWheel';
import { breakableParts } from '../assets/cars/build/openWheelParts';
import { LIVERY_BOX, OPEN_WHEEL } from '../assets/cars/openWheel';

const MODELS = [
  { file: 'open-wheel.glb', detail: 'near', most: 3500 },
  { file: 'open-wheel-far.glb', detail: 'far', most: 700 },
] as const;

test.each(MODELS)('$file is up to date and within its triangle budget', ({ file, detail, most }) => {
  const nodes = openWheelCar(detail);
  const saved = readFileSync(new URL(`../assets/cars/${file}`, import.meta.url));
  // If this fails: npx tsx assets/cars/build/main.ts
  expect(Buffer.from(writeGlb('OpenWheel', nodes, MATERIALS)).equals(saved)).toBe(true);
  expect(nodes.reduce((n, { part }) => n + part.triangles, 0)).toBeLessThanOrEqual(most);
});

test.each(MODELS)('$file follows the car checklist', ({ detail }) => {
  const nodes = openWheelCar(detail);
  expect(nodes.map((n) => n.name)).toEqual(['Body', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']);
  const [body, ...wheels] = nodes;
  expect(body!.at).toBeUndefined(); // The livery is projected in the body's own space.
  for (const material of Object.keys(OPEN_WHEEL.livery)) expect(body!.part.faces.has(material)).toBe(true);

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

test('the pieces of a damaged car are up to date, and lie where they are on the whole car', () => {
  const pieces = breakableParts();
  const saved = readFileSync(new URL('../assets/cars/open-wheel-parts.glb', import.meta.url));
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
  const body = openWheelCar('near').filter((n) => n.name === 'Body');
  const rest = pieces.filter((n) => !n.name.startsWith('Flat_'));
  for (const { at } of rest) expect(at).toBeUndefined();
  for (const material of Object.keys(OPEN_WHEEL.livery)) {
    const whole = reach(body, material);
    reach(rest, material).forEach((edge, i) => expect(edge).toBeCloseTo(whole[i]!, 3));
  }
});
