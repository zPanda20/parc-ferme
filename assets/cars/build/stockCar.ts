/**
 * A stand-in for the stock cars until their own models are here: a plain Gen 4 shape with covered wheels,
 * a greenhouse and a spoiler, in the team's colours. Change a number and run `npx tsx assets/cars/build/main.ts`.
 */
import { type CarNode, type MaterialDef, Part, type Vec3 } from './mesh';
import { MATERIALS, plate, SIDES, wheel, WHEEL_RADIUS } from './openWheel';

const { Helmet: _helmet, ...SHARED } = MATERIALS;
export const STOCK_MATERIALS: Record<string, MaterialDef> = {
  ...SHARED,
  Glass: { colour: '#1d242c', roughness: 0.2, metalness: 0.2 },
  Headlight: { colour: '#e9edf0', roughness: 0.3 },
};

const AXLES = { front: 1.4, rear: -1.39 };
const TRACK = 0.79;
const TYRE_WIDTH = 0.28;
const SILL = 0.15;
/** Round each wheel: metres along from its axle, and how high the side is cut away there. */
const ARCH: [along: number, up: number][] = [[-0.42, SILL], [-0.37, 0.42], [-0.2, 0.67], [0.2, 0.67], [0.37, 0.42], [0.42, SILL]];

/** The body from above and from the side: half its width, the height of its shoulder and of its middle. */
const SHAPE: [z: number, half: number, shoulder: number, middle: number][] = [
  [2.55, 0.66, 0.5, 0.53],
  [2.4, 0.84, 0.6, 0.64],
  [2.0, 0.93, 0.7, 0.75],
  [0.95, 0.95, 0.8, 0.88],
  [0.3, 0.95, 0.83, 0.9],
  [-1.2, 0.95, 0.88, 0.94],
  [-1.9, 0.94, 0.9, 0.97],
  [-2.45, 0.88, 0.9, 0.97],
  [-2.55, 0.84, 0.86, 0.92],
];

function shapeAt(z: number): { half: number; shoulder: number; middle: number } {
  const next = Math.max(1, SHAPE.findIndex((s) => s[0] <= z));
  const [a, b] = [SHAPE[next - 1]!, SHAPE[next]!];
  const share = (a[0] - z) / (a[0] - b[0]);
  const mix = (i: 1 | 2 | 3) => a[i] + (b[i] - a[i]) * share;
  return { half: mix(1), shoulder: mix(2), middle: mix(3) };
}

function shell(part: Part): void {
  const cuts = new Map<number, number>(SHAPE.map(([z]) => [z, SILL]));
  for (const axle of Object.values(AXLES)) {
    for (const z of [...cuts.keys()]) if (Math.abs(z - axle) <= 0.42) cuts.delete(z);
    for (const [along, up] of ARCH) cuts.set(axle + along, up);
  }
  const ring = ([z, sill]: [number, number]): Vec3[] => {
    const { half, shoulder, middle } = shapeAt(z);
    const side: [number, number][] = [[half - 0.02, sill], [half, Math.max(sill + 0.02, 0.45)], [half - 0.02, Math.max(sill + 0.04, shoulder - 0.08)], [half - 0.12, shoulder], [0.35, middle]];
    return [...side.map(([x, y]): Vec3 => [x, y, z]), ...side.toReversed().map(([x, y]): Vec3 => [-x, y, z])];
  };
  const rings = [...cuts].sort((a, b) => b[0] - a[0]).map(ring);
  // Going round: 0 lower side, 1 side, 2 shoulder, 3 and 4 the top, then the same on the right, 9 underneath.
  rings.slice(1).forEach((r, i) => part.band((side) => (side === 9 ? null : side === 0 || side === 8 ? 'Paint2' : 'Paint'), rings[i]!, r));
  part.cap('Paint', rings[0]!, [0, 0, 1]);
  part.cap('Paint2', rings.at(-1)!, [0, 0, -1]);
}

/** Dark, between the wheels: nobody sees through the arches. */
function floor(part: Part): void {
  const across = (z: number): Vec3[] => [[0.58, 0.12, z], [0.58, 0.72, z], [-0.58, 0.72, z], [-0.58, 0.12, z]];
  part.slab('Trim', across(2.3), across(-2.3));
  // A splitter under the nose.
  const lip = (y: number): Vec3[] => [[0.68, y, 2.55], [0.9, y, 2.3], [-0.9, y, 2.3], [-0.68, y, 2.55]];
  part.slab('Trim', lip(0.1), lip(0.17));
}

/** Windscreen, roof and rear window. */
function greenhouse(part: Part): void {
  const base: Vec3[] = [[0.74, 0.83, 0.78], [0.82, 0.86, -0.1], [0.8, 0.9, -1.0], [0.68, 0.92, -1.72]];
  const roof: Vec3[] = [[0.55, 1.27, 0.02], [0.6, 1.3, -0.3], [0.59, 1.29, -0.72], [0.52, 1.25, -0.98]];
  const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
  for (const s of SIDES) {
    const [b, r] = s > 0 ? [base, roof] : [base.map(mirror), roof.map(mirror)];
    // The door's window has a net in it, and the one behind it is painted over at the edges.
    part.quad('Paint', b[0]!, b[1]!, r[1]!, r[0]!, [s, 0.4, 0.2]);
    part.quad('Glass', b[1]!, b[2]!, r[2]!, r[1]!, [s, 0.4, 0]);
    part.quad('Paint', b[2]!, b[3]!, r[3]!, r[2]!, [s, 0.4, -0.2]);
  }
  part.quad('Glass', base[0]!, mirror(base[0]!), mirror(roof[0]!), roof[0]!, [0, 0.5, 1]);
  part.quad('Glass', base[3]!, mirror(base[3]!), mirror(roof[3]!), roof[3]!, [0, 0.5, -1]);
  for (let i = 0; i < 3; i++) part.quad('Paint2', roof[i]!, mirror(roof[i]!), mirror(roof[i + 1]!), roof[i + 1]!, [0, 1, 0]);
}

function details(part: Part): void {
  const blade = (z: number, y: number): Vec3[] => [[0.76, y, z], [-0.76, y, z], [-0.76, y, z - 0.03], [0.76, y, z - 0.03]];
  part.slab('Paint2', blade(-2.4, 0.94), blade(-2.52, 1.09));
  for (const s of SIDES) {
    // Decals in place of lamps, as on the real ones.
    part.quad('Headlight', [s * 0.44, 0.47, 2.556], [s * 0.66, 0.46, 2.552], [s * 0.7, 0.36, 2.545], [s * 0.44, 0.37, 2.556], [0, 0, 1]);
    part.quad('Taillight', [s * 0.42, 0.78, -2.556], [s * 0.76, 0.76, -2.556], [s * 0.76, 0.62, -2.556], [s * 0.42, 0.64, -2.556], [0, 0, -1]);
    plate(part, 'Paint', s * 0.82, 0.12, [[0.62, 0.86], [0.6, 0.97], [0.5, 0.97], [0.48, 0.86]]);
  }
  part.quad('Trim', [0.4, 0.33, 2.556], [-0.4, 0.33, 2.556], [-0.4, 0.21, 2.556], [0.4, 0.21, 2.556], [0, 0, 1]);
}

export function stockCar(): CarNode[] {
  const body = new Part();
  shell(body);
  floor(body);
  greenhouse(body);
  details(body);
  const corner = (name: string, s: 1 | -1, z: number): CarNode => ({ name, part: wheel(s, TYRE_WIDTH, 'near'), at: [s * TRACK, WHEEL_RADIUS, z] });
  return [
    { name: 'Body', part: body },
    corner('Wheel_FL', 1, AXLES.front),
    corner('Wheel_FR', -1, AXLES.front),
    corner('Wheel_RL', 1, AXLES.rear),
    corner('Wheel_RR', -1, AXLES.rear),
  ];
}
