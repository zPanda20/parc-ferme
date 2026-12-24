/**
 * The same car in pieces, for showing damage: `open-wheel-parts.glb`, and `open-wheel-low-parts.glb`. Every piece is drawn where it
 * sits on an undamaged car, because the livery is projected by that place. Bending one is done by
 * turning its node (see ../damage.ts), and then the paint goes with it.
 */
import type { Chassis } from '../../../shared/carSetup';
import { type CarNode, Part, type Vec3 } from './mesh';
import {
  aerofoil,
  brakeDuct,
  centred,
  disc,
  driver,
  engineCover,
  floor,
  FRONT,
  frontArms,
  NOSE_PILLAR,
  plate,
  REAR,
  rearArms,
  sidepod,
  SIDES,
  trimmings,
  tub,
  WING_PILLAR,
} from './openWheel';
import { type Plane, type Section, SHAPES, type Shape } from './shapes';

type Side = 1 | -1;
const letter = (s: Side) => (s === 1 ? 'L' : 'R');

/** Where each half of the front wing snaps, metres from the middle. */
const BREAK = 0.46;
/** How ragged the snapped edge is, for each point of the wing's outline. */
const RAGGED = [0.03, -0.035, 0.045, -0.02, 0.01];

function made(draw: (part: Part) => void): Part {
  const part = new Part();
  draw(part);
  return centred(part);
}

/** Part of a wing plane that runs straight from one section to another. A snapped end shows bare carbon. */
function plane(part: Part, material: string, s: Side, root: Section, tip: Section, piece: 'inner' | 'outer'): void {
  const [a, b] = [root, tip].map(([x, ...rest]) => aerofoil(true, s * x, ...rest)) as [Vec3[], Vec3[]];
  const along = (x: number) => (x - root[0]) / (tip[0] - root[0]);
  const snapped = a.map((p, i): Vec3 => {
    const t = along(BREAK + RAGGED[i]!);
    return [p[0] + (b[i]![0] - p[0]) * t, p[1] + (b[i]![1] - p[1]) * t, p[2] + (b[i]![2] - p[2]) * t];
  });
  const [from, to] = piece === 'inner' ? [a, snapped] : [snapped, b];
  part.band(material, from, to);
  part.cap(piece === 'inner' ? material : 'Trim', from, [-s, 0, 0]);
  part.cap(piece === 'inner' ? 'Trim' : material, to, [s, 0, 0]);
}

function frontWingPiece({ frontWing, frontEndplate }: Shape, s: Side, piece: 'inner' | 'outer'): Part {
  return made((part) => {
    for (const { material, root, tip } of frontWing) plane(part, material, s, root, tip, piece);
    if (piece === 'outer') plate(part, 'Paint2', s * 0.95, 0.022, frontEndplate);
  });
}

function rearPlanes(planes: readonly Plane[]): Part {
  return made((part) => {
    for (const { material, tip: [x, ...rest] } of planes) part.slab(material, aerofoil(true, -x, ...rest), aerofoil(true, x, ...rest));
  });
}

/** What is left of a tyre: sagging walls, a tread worn to ribbons. Sits where the whole tyre does, around the hub. */
function flatTyre(s: Side, width: number): Part {
  const part = new Part();
  const segments = 20;
  const half = width / 2;
  // Made-up but fixed, and different enough from one to the next to look torn.
  const torn = (i: number) => [0, 0.035, -0.02, 0.02, -0.035, 0.01, 0.045, -0.01][(i * 3) % 8]!;
  const ring = (out: number, r: number, rough = 0): Vec3[] =>
    Array.from({ length: segments }, (_, i) => {
      const a = ((i + 0.5) / segments) * 2 * Math.PI;
      const radius = r + rough * torn(i);
      return [s * (out + rough * torn(i + 5) * 0.8), radius * Math.cos(a), radius * Math.sin(a)];
    });
  const [inBead, inEdge, middle, outEdge, outBead] = [ring(-half + 0.02, 0.2), ring(-half - 0.01, 0.262, 0.6), ring(0, 0.25, 1), ring(half + 0.025, 0.262, 0.6), ring(half - 0.005, 0.2)];
  part.band('Tyre', inEdge, middle);
  part.band('Tyre', middle, outEdge);
  disc(part, 'Tyre', inBead, inEdge, -s);
  // The coloured ring, broken up.
  const [paintOut, paintIn] = [ring(half + 0.016, 0.243, 0.3), ring(half + 0.008, 0.22)];
  disc(part, 'Tyre', outEdge, paintOut, s);
  disc(part, (i) => (i % 10 < 6 && i % 4 !== 3 ? 'TyreMark' : 'Tyre'), paintOut, paintIn, s);
  disc(part, 'Tyre', paintIn, outBead, s);
  // Ribbons of tread, standing out behind.
  for (const [i, out, length] of [[1, 0.5, 0.05], [6, -0.45, 0.04], [11, 0.1, 0.06], [15, -0.2, 0.045]] as const) {
    const a = ((i + 0.5) / segments) * 2 * Math.PI;
    const at = (angle: number, r: number, x: number): Vec3 => [s * (out * half + x), r * Math.cos(angle), r * Math.sin(angle)];
    const strip = (lift: number): Vec3[] => [at(a, 0.245 + lift, -0.05), at(a, 0.245 + lift, 0.05), at(a - 0.35, 0.25 + length + lift, 0.03), at(a - 0.35, 0.25 + length + lift, -0.04)];
    part.slab('Tyre', strip(0), strip(0.014));
  }
  // The rim as on the whole wheel, but scraped: no spokes picked out.
  part.cap('Tyre', inBead, [-s, 0, 0]);
  const lip = ring(half - 0.012, 0.182);
  disc(part, 'Rim', outBead, lip, s);
  const dish = ring(half - 0.085, 0.165);
  part.band('Rim', lip, dish, true);
  disc(part, (i) => (i % 4 < 2 ? 'Rim' : 'Tyre'), dish, ring(half - 0.06, 0.05), s);
  part.cap('Rim', ring(half - 0.06, 0.05), [s, 0, 0]);
  return part;
}

export function breakableParts(chassis: Chassis): CarNode[] {
  const shape = SHAPES[chassis];
  const nodes: CarNode[] = [
    {
      name: 'Core',
      part: made((part) => {
        tub(part, true);
        driver(part, true);
        engineCover(part, true);
        for (const s of SIDES) sidepod(part, shape, s, true);
        floor(part, shape, true);
        trimmings(part, shape);
        for (const s of SIDES) {
          brakeDuct(part, s);
          plate(part, 'Trim', s * 0.055, 0.02, NOSE_PILLAR);
          plate(part, 'Trim', s * 0.05, 0.018, WING_PILLAR);
        }
      }),
    },
    { name: 'RearWing_Top', part: rearPlanes(shape.rearWingTop) },
    { name: 'RearWing_Low', part: rearPlanes(shape.rearWingLow) },
  ];
  for (const s of SIDES) {
    const side = letter(s);
    nodes.push(
      { name: `FrontWing_${side}_In`, part: frontWingPiece(shape, s, 'inner') },
      { name: `FrontWing_${side}_Out`, part: frontWingPiece(shape, s, 'outer') },
      { name: `RearWing_Plate_${side}`, part: made((part) => plate(part, 'Paint', s * 0.51, 0.024, shape.rearEndplate)) },
      { name: `Arms_F${side}`, part: made((part) => frontArms(part, s)) },
      { name: `Arms_R${side}`, part: made((part) => rearArms(part, s)) },
      { name: `Flat_F${side}`, part: flatTyre(s, FRONT.width) },
      { name: `Flat_R${side}`, part: flatTyre(s, REAR.width) },
    );
  }
  return nodes;
}

