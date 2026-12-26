/**
 * The open-wheel car, in the style of a mid-1990s single-seater: low needle nose, big slick
 * tyres, long sidepods with a narrow tail and an airbox over an open cockpit. No halo.
 * What differs between the two chassis is in shapes.ts, the rest is here.
 * Change a number and run `npx tsx assets/cars/build/main.ts`.
 */
import type { Chassis } from '../../../shared/carSetup';
import { type CarNode, type MaterialDef, Part, type Vec3 } from './mesh';
import { type Point, type Section, SHAPES, type Shape, type Sidepod } from './shapes';

/** Few, because each one on each node is a draw call, and there are 24 cars. */
export const MATERIALS: Record<string, MaterialDef> = {
  /** Team colour 1. */
  Paint: { colour: '#c8ccd2', roughness: 0.38, livery: true },
  /** Team colour 2. */
  Paint2: { colour: '#5a6270', roughness: 0.38, livery: true },
  Trim: { colour: '#15171a', roughness: 0.7 },
  Metal: { colour: '#8b9098', roughness: 0.4, metalness: 0.4 },
  /** The driver's helmet and overalls. */
  Helmet: { colour: '#f2f1ec', roughness: 0.3 },
  Taillight: { colour: '#c3141c', roughness: 0.4 },
  Tyre: { colour: '#1a1b1d', roughness: 0.95 },
  /** The ring of paint on the tyre wall. One colour per compound, later. */
  TyreMark: { colour: '#e9c832', roughness: 0.8 },
  Rim: { colour: '#c4c8ce', roughness: 0.35, metalness: 0.3 },
};

export type Detail = 'near' | 'far';

/** The shapes below are drawn from the middle of the wheelbase. The car's origin is this much further forward, in the middle of the car. */
const CENTRE = 0.14;
export const WHEEL_RADIUS = 0.33;
export const FRONT = { x: 0.835, z: 1.5, width: 0.31 };
export const REAR = { x: 0.795, z: -1.42, width: 0.4 };

export const SIDES = [1, -1] as const;

/** Half an outline, bottom to top, mirrored into a whole ring. Point i's mirror image is point (2n - 1 - i). */
const mirrored = (z: number, half: readonly Point[]): Vec3[] => [
  ...half.map(([x, y]): Vec3 => [x, y, z]),
  ...half.toReversed().map(([x, y]): Vec3 => [-x, y, z]),
];

/** The nose and the monocoque, tip first: bottom edge, widest point, shoulder, top edge. */
const TUB: [z: number, half: Point[]][] = [
  [2.46, [[0.045, 0.225], [0.065, 0.255], [0.06, 0.3], [0.04, 0.315]]],
  [2.32, [[0.08, 0.205], [0.11, 0.255], [0.105, 0.34], [0.075, 0.365]]],
  [1.95, [[0.11, 0.19], [0.15, 0.27], [0.145, 0.39], [0.115, 0.43]]],
  [1.5, [[0.14, 0.17], [0.19, 0.28], [0.185, 0.44], [0.15, 0.495]]],
  [1.05, [[0.19, 0.12], [0.24, 0.28], [0.235, 0.5], [0.19, 0.56]]],
  [0.62, [[0.26, 0.08], [0.31, 0.28], [0.305, 0.55], [0.24, 0.63]]],
  [0.25, [[0.3, 0.07], [0.35, 0.28], [0.345, 0.57], [0.27, 0.66]]],
  [-0.14, [[0.32, 0.07], [0.36, 0.28], [0.355, 0.6], [0.27, 0.73]]],
  [-0.7, [[0.28, 0.07], [0.3, 0.26], [0.28, 0.46], [0.2, 0.56]]],
  [-1.3, [[0.16, 0.1], [0.2, 0.22], [0.18, 0.34], [0.12, 0.4]]],
];
/** Which of the lengths between those is the cockpit opening. */
const COCKPIT = [5, 6];
const COCKPIT_FLOOR = 0.42;

/**
 * From the airbox over the driver's head back to the gearbox: base, side, neck, airbox side, spine.
 * The airbox grows out of the neck and melts into the spine.
 */
const ENGINE_COVER: [z: number, half: Point[]][] = [
  [-0.1, [[0.27, 0.6], [0.2, 0.74], [0.1, 0.835], [0.135, 0.9], [0.075, 0.995]]],
  [-0.38, [[0.285, 0.52], [0.215, 0.7], [0.12, 0.84], [0.135, 0.91], [0.07, 1.0]]],
  [-0.72, [[0.27, 0.42], [0.2, 0.63], [0.115, 0.79], [0.085, 0.87], [0.04, 0.925]]],
  [-1.08, [[0.225, 0.35], [0.155, 0.54], [0.085, 0.68], [0.055, 0.745], [0.025, 0.785]]],
  [-1.45, [[0.16, 0.32], [0.12, 0.44], [0.07, 0.535], [0.04, 0.585], [0.02, 0.61]]],
  [-1.82, [[0.09, 0.3], [0.08, 0.35], [0.05, 0.4], [0.035, 0.425], [0.015, 0.44]]],
];

/** A wing section, leading edge first: a wedge with a rounded nose. Angle in radians, tail up. */
export function aerofoil(near: boolean, x: number, y: number, front: number, chord: number, thick: number, angle: number): Vec3[] {
  const outline: Point[] = near ? [[0, 0], [0.12, 0.5], [0.45, 0.45], [1, 0.08], [0.4, -0.5]] : [[0, 0], [0.3, 0.5], [1, 0]];
  return outline.map(([along, up]) => {
    const [a, b] = [along * chord, up * thick];
    return [x, y + a * Math.sin(angle) + b * Math.cos(angle), front - a * Math.cos(angle) + b * Math.sin(angle)];
  });
}

/** An upright plate standing along the car: its outline as [z, y], and where it is. */
export function plate(part: Part, material: string, x: number, thick: number, outline: readonly Point[], lean = 0): void {
  const at = (side: number) => outline.map(([z, y]): Vec3 => [x + side * (thick / 2) + lean * (y - outline[0]![1]), y, z]);
  part.slab(material, at(-1), at(1));
}

function box(part: Part, material: string, [x, y, z]: Vec3, [w, h, l]: Vec3): void {
  const face = (dx: number): Vec3[] => [
    [x + dx, y - h / 2, z - l / 2],
    [x + dx, y + h / 2, z - l / 2],
    [x + dx, y + h / 2, z + l / 2],
    [x + dx, y - h / 2, z + l / 2],
  ];
  part.slab(material, face(-w / 2), face(w / 2));
}

function loft(part: Part, sections: [number, Point[]][], material: (length: number, side: number) => string | null): Vec3[][] {
  const rings = sections.map(([z, half]) => mirrored(z, half));
  rings.slice(1).forEach((ring, i) => part.band((side) => material(i, side), rings[i]!, ring));
  return rings;
}

export function tub(part: Part, near: boolean): void {
  // Going round a ring: 0 lower side, 1 side, 2 shoulder, 3 top, 4 to 6 the same on the right, 7 underneath.
  const rings = loft(part, TUB, (length, side) => {
    if (side === 7) return near ? 'Trim' : null;
    if (length < 2) return 'Paint2';
    if (side === 3 && COCKPIT.includes(length)) return null;
    return 'Paint';
  });
  part.cap('Paint2', rings[0]!, [0, 0, 1]);

  // Down into the cockpit.
  const rim = COCKPIT.concat(COCKPIT.at(-1)! + 1).map((i) => rings[i]!);
  const lip = [...rim.map((r) => r[3]!), ...rim.toReversed().map((r) => r[4]!)];
  const floor = lip.map(([x, , z]): Vec3 => [x * 0.9, COCKPIT_FLOOR, z]);
  part.band('Trim', lip, floor, true);
  part.cap('Trim', floor, [0, 1, 0]);

  if (!near) return;
  // A low screen wrapped round the front of the opening.
  const screen: Vec3[] = [[0.255, 0.65, 0.3], [0.225, 0.645, 0.56], [0.1, 0.64, 0.7], [-0.1, 0.64, 0.7], [-0.225, 0.645, 0.56], [-0.255, 0.65, 0.3]];
  const height = [0.02, 0.08, 0.1, 0.1, 0.08, 0.02];
  const edge = screen.map(([x, y, z], i): Vec3 => [x * 0.94, y + height[i]!, z - 0.09]);
  for (let i = 0; i < screen.length - 1; i++) {
    const corners = [screen[i]!, screen[i + 1]!, edge[i + 1]!, edge[i]!] as const;
    part.quad('Trim', ...corners, [corners[0][0] + corners[1][0], 0.4, 1]);
    // The inside, a finger's width in, so that the two never flicker through each other.
    const inside = corners.map(([x, y, z]): Vec3 => [x * 0.97, y, z - 0.01]) as [Vec3, Vec3, Vec3, Vec3];
    part.quad('Trim', ...inside, [-corners[0][0] - corners[1][0], -0.4, -1]);
  }
}

export function driver(part: Part, near: boolean): void {
  const round = near ? 10 : 5;
  const centre: Vec3 = [0, 0.785, 0.09];
  // Chin, jaw, visor bottom, visor top, crown: height, radius, and how far forward.
  const levels = near
    ? [[-0.13, 0.085], [-0.06, 0.13], [0.0, 0.142], [0.055, 0.135], [0.105, 0.095], [0.135, 0.035]]
    : [[-0.12, 0.09], [0.0, 0.142], [0.13, 0.06]];
  const rings = levels.map(([y, r]) =>
    Array.from({ length: round }, (_, i): Vec3 => {
      const a = ((i + 0.5) / round) * 2 * Math.PI;
      return [centre[0] + r! * 0.9 * Math.sin(a), centre[1] + y!, centre[2] + r! * 1.12 * Math.cos(a)];
    }),
  );
  rings.slice(1).forEach((ring, level) => {
    const visor = (side: number) => near && level === 2 && (side <= 1 || side >= round - 3);
    part.band((side) => (visor(side) ? 'Trim' : near && level === 3 ? 'Paint2' : 'Helmet'), rings[level]!, ring);
  });
  part.cap('Helmet', rings.at(-1)!, [0, 1, 0]);
  if (!near) return;
  const shoulders = (z: number, y: number): Vec3[] => [[0.22, 0.42, z], [0.2, y - 0.06, z], [0.1, y, z], [-0.1, y, z], [-0.2, y - 0.06, z], [-0.22, 0.42, z]];
  part.slab('Helmet', shoulders(0.2, 0.62), shoulders(-0.12, 0.68));
  for (const s of SIDES) part.bar('Helmet', [s * 0.19, 0.59, 0.12], [s * 0.1, 0.6, 0.41], 0.09, 0.08);
  box(part, 'Trim', [0, 0.605, 0.43], [0.24, 0.12, 0.03]);
}

export function engineCover(part: Part, near: boolean): void {
  const sections = near ? ENGINE_COVER : ENGINE_COVER.filter((_, i) => i !== 1 && i !== 4);
  // Side 9 is underneath, inside the tub.
  const rings = loft(part, sections, (_, side) => (side === 9 ? null : side >= 3 && side <= 5 ? 'Paint2' : 'Paint'));
  const front = rings[0]!;
  part.cap('Trim', [front[0]!, front[1]!, front[2]!, front[7]!, front[8]!, front[9]!], [0, 0, 1]); // headrest
  part.cap('Trim', rings.at(-1)!, [0, 0, -1]);

  const mouth = front.slice(2, 8);
  if (!near) return part.cap('Trim', mouth, [0, 0, 1]);
  const inner = mouth.map(([x, y, z]): Vec3 => [x * 0.8, 0.915 + (y - 0.915) * 0.78, z]);
  lip(part, 'Paint2', mouth, inner);
  hole(part, inner, -0.22);
}

/** The flat edge round an opening that faces forward. */
function lip(part: Part, material: string, outside: Vec3[], inside: Vec3[]): void {
  outside.forEach((p, i) => {
    const j = (i + 1) % outside.length;
    part.quad(material, p, outside[j]!, inside[j]!, inside[i]!, [0, 0, 1]);
  });
}

/** A dark opening that faces forward, `back` being where it ends. */
function hole(part: Part, edge: Vec3[], back: number): void {
  const end = edge.map(([x, y]): Vec3 => [x, y, back]);
  part.band('Trim', edge, end, true);
  part.cap('Trim', end, [0, 0, 1]);
}

/** How much further out the paint of a sidepod comes from, at a place along it. */
function paintShift(sections: readonly Sidepod[], z: number): number {
  const shift = ({ out, paintOut = out }: Sidepod) => paintOut - out;
  const next = sections.findIndex((s) => s.z <= z);
  if (next === 0) return shift(sections[0]!);
  if (next < 0) return shift(sections.at(-1)!);
  const [a, b] = [sections[next - 1]!, sections[next]!];
  return shift(a) + ((shift(b) - shift(a)) * (a.z - z)) / (a.z - b.z);
}

export function sidepod(part: Part, { sidepod: sections }: Shape, s: 1 | -1, near: boolean): void {
  const ring = ({ z, rake, out, shoulder, top, inner }: Sidepod): Vec3[] => [
    [s * inner, 0.08, z],
    [s * (out - 0.03), 0.08, z],
    [s * out, 0.2, z - rake * 0.25],
    [s * out, shoulder - 0.1, z - rake * 0.7],
    [s * (out - 0.01), shoulder, z - rake * 0.85],
    [s * (out - 0.09), top, z - rake],
    [s * inner, top + 0.02, z - rake],
  ];
  const rings = sections.map(ring);
  part.paintFrom = ([x, y, z]) => [x + s * paintShift(sections, z), y, z];
  const skin = (side: number) => (side === 0 ? null : side === 6 ? null : side === 2 ? 'Paint2' : 'Paint');
  rings.slice(1).forEach((r, i) => part.band(skin, rings[i]!, r));
  part.cap('Trim', rings.at(-1)!, [0, 0, -1]);

  // The radiator inlet: a painted lip, then a dark hole.
  const mouth = rings[0]!;
  if (!near) {
    part.cap('Trim', mouth, [0, 0, 1]);
    part.paintFrom = (p) => p;
    return;
  }
  const [cx, cy] = [s * (sections[0]!.out - 0.17), 0.31];
  const inner = mouth.map(([x, y, z]): Vec3 => [cx + (x - cx) * 0.8, cy + (y - cy) * 0.82, z - 0.015]);
  lip(part, 'Paint', mouth, inner);
  hole(part, inner, 0.16);
  part.paintFrom = (p) => p;
}

export function floor(part: Part, { floor: wide }: Shape, near: boolean): void {
  const outline: Point[] = [[0.3, 0.62], [wide - 0.07, 0.42], [wide, 0.0], [wide, -0.85], [0.52, -1.08], [0.5, -1.72]];
  const level = (y: number): Vec3[] => [
    ...outline.map(([x, z]): Vec3 => [x, y, z]),
    ...outline.toReversed().map(([x, z]): Vec3 => [-x, y, z]),
  ];
  if (near) part.slab('Trim', level(0.045), level(0.085));
  else part.cap('Trim', level(0.085), [0, 1, 0]);

  // The diffuser sweeps up behind the gearbox.
  const ramp = (y: number): Vec3[] => [[0.5, y, -1.7], [0.5, y + 0.15, -2.05], [-0.5, y + 0.15, -2.05], [-0.5, y, -1.7]];
  if (!near) part.cap('Trim', ramp(0.08), [0, 1, 0]);
  else {
    part.slab('Trim', ramp(0.05), ramp(0.08));
    for (const x of [-0.49, -0.17, 0.17, 0.49]) plate(part, 'Trim', x, 0.015, [[-1.66, 0.05], [-1.7, 0.08], [-2.05, 0.22], [-2.05, 0.06]]);
  }

  const gearbox: [number, Point[]][] = [
    [-1.28, [[0.13, 0.12], [0.15, 0.2], [0.13, 0.34], [0.08, 0.38]]],
    [-1.95, [[0.08, 0.2], [0.09, 0.24], [0.08, 0.34], [0.05, 0.37]]],
    [-2.22, [[0.05, 0.25], [0.06, 0.27], [0.055, 0.33], [0.03, 0.35]]],
  ];
  const rings = loft(part, near ? gearbox : [gearbox[0]!, gearbox[2]!], () => 'Metal');
  part.cap('Taillight', rings.at(-1)!, [0, 0, -1]);
  if (!near) return;
  // Exhausts, either side of the engine cover.
  for (const s of SIDES) {
    const pipe = (z: number, x: number, y: number, r: number) =>
      Array.from({ length: 6 }, (_, i): Vec3 => [s * x + r * Math.cos((i * Math.PI) / 3), y + r * Math.sin((i * Math.PI) / 3), z]);
    const end = pipe(-1.78, 0.17, 0.41, 0.045);
    part.band('Metal', pipe(-1.3, 0.17, 0.33, 0.045), end);
    part.cap('Trim', end, [0, 0, -1]);
  }
}

export const NOSE_PILLAR: Point[] = [[2.5, 0.11], [2.42, 0.26], [2.14, 0.26], [2.28, 0.11]];
export const WING_PILLAR: Point[] = [[-1.95, 0.32], [-1.95, 0.5], [-2.12, 0.55], [-2.12, 0.32]];

/** The wing section at one end of a plane, on side `s`. */
const sectionAt = (near: boolean, s: number, [x, ...rest]: Section) => aerofoil(near, s * x, ...rest);

function frontWing(part: Part, { frontWing: planes, frontEndplate }: Shape, near: boolean): void {
  // The main plane runs from one endplate to the other.
  const main = planes[0]!;
  part.slab(main.material, sectionAt(near, -1, main.tip), sectionAt(near, 1, main.tip));
  for (const s of SIDES) {
    for (const { material, root, tip, nearOnly } of planes.slice(1))
      if (near || !nearOnly) part.slab(material, sectionAt(near, s, root), sectionAt(near, s, tip));
    plate(part, 'Paint2', s * 0.95, 0.022, frontEndplate);
    // What holds it to the nose.
    if (near) plate(part, 'Trim', s * 0.055, 0.02, NOSE_PILLAR);
  }
}

function rearWing(part: Part, { rearWingTop, rearWingLow, rearEndplate }: Shape, near: boolean): void {
  for (const { material, tip, nearOnly } of [...rearWingTop, ...rearWingLow])
    if (near || !nearOnly) part.slab(material, sectionAt(near, -1, tip), sectionAt(near, 1, tip));
  for (const s of SIDES) {
    plate(part, 'Paint', s * 0.51, 0.024, rearEndplate);
    if (near) plate(part, 'Trim', s * 0.05, 0.018, WING_PILLAR);
  }
}

const ROD = [0.045, 0.022] as const;

export function frontArms(part: Part, s: 1 | -1): void {
  const f = (y: number, z = FRONT.z): Vec3 => [s * 0.72, y, z];
  part.bar('Trim', [s * 0.17, 0.42, 1.78], f(0.43), ...ROD);
  part.bar('Trim', [s * 0.2, 0.46, 1.22], f(0.43), ...ROD);
  part.bar('Trim', [s * 0.13, 0.2, 1.82], f(0.2), ...ROD);
  part.bar('Trim', [s * 0.18, 0.17, 1.2], f(0.2), ...ROD);
  part.bar('Trim', [s * 0.17, 0.44, 1.56], f(0.22), 0.03, 0.03); // push rod
  part.bar('Trim', [s * 0.16, 0.36, 1.66], f(0.35, 1.62), 0.025, 0.02); // track rod
}

export function rearArms(part: Part, s: 1 | -1): void {
  const r = (y: number, z = REAR.z): Vec3 => [s * 0.64, y, z];
  part.bar('Trim', [s * 0.13, 0.4, -1.2], r(0.45), ...ROD);
  part.bar('Trim', [s * 0.07, 0.36, -1.8], r(0.45), ...ROD);
  part.bar('Trim', [s * 0.13, 0.16, -1.2], r(0.19), ...ROD);
  part.bar('Trim', [s * 0.07, 0.22, -1.85], r(0.19), ...ROD);
  part.bar('Metal', [s * 0.1, 0.3, -1.45], r(0.33), 0.06, 0.06); // driveshaft
}

/** Just inside the front wheels. */
export function brakeDuct(part: Part, s: 1 | -1): void {
  box(part, 'Trim', [s * 0.675, 0.31, FRONT.z + 0.03], [0.05, 0.22, 0.2]);
}

function suspension(part: Part): void {
  for (const s of SIDES) {
    frontArms(part, s);
    rearArms(part, s);
    brakeDuct(part, s);
  }
}

export function trimmings(part: Part, { bargeboards }: Shape): void {
  for (const s of SIDES) {
    // Mirrors.
    part.bar('Trim', [s * 0.29, 0.6, 0.55], [s * 0.42, 0.7, 0.52], 0.03, 0.015);
    box(part, 'Paint', [s * 0.45, 0.72, 0.52], [0.15, 0.075, 0.06]);
    part.quad('Metal', ...([[0.39, 0.69], [0.39, 0.75], [0.51, 0.75], [0.51, 0.69]] as const).map(([x, y]): Vec3 => [s * x, y, 0.488]) as [Vec3, Vec3, Vec3, Vec3], [0, 0, -1]);
    if (!bargeboards) continue;
    // Between the front wheels and the sidepods.
    plate(part, 'Paint2', s * 0.46, 0.018, [[1.02, 0.07], [0.98, 0.33], [0.62, 0.38], [0.58, 0.07]]);
    part.bar('Trim', [s * 0.24, 0.22, 0.85], [s * 0.455, 0.22, 0.85], 0.04, 0.015);
  }
  // Camera pod on the airbox, and the aerial on the nose.
  box(part, 'Trim', [0, 1.02, -0.22], [0.05, 0.05, 0.12]);
  part.bar('Trim', [0, 0.58, 0.88], [0, 0.74, 0.8], 0.014, 0.014);
}

function body(shape: Shape, detail: Detail): Part {
  const part = new Part();
  const near = detail === 'near';
  tub(part, near);
  driver(part, near);
  engineCover(part, near);
  for (const s of SIDES) sidepod(part, shape, s, near);
  floor(part, shape, near);
  frontWing(part, shape, near);
  rearWing(part, shape, near);
  if (near) {
    suspension(part);
    trimmings(part, shape);
  }
  return centred(part);
}

/** From the drawing's origin to the car's. */
export function centred(part: Part): Part {
  for (const { positions, paint } of part.faces.values())
    for (let i = 2; i < positions.length; i += 3) {
      positions[i]! -= CENTRE;
      paint[i]! -= CENTRE;
    }
  return part;
}

/** A slick on a deep-dished rim, centred on its hub. `s` is the side of the car it's on. */
export function wheel(s: 1 | -1, width: number, detail: Detail): Part {
  const part = new Part();
  const near = detail === 'near';
  const segments = near ? 20 : 8;
  const ring = (out: number, r: number): Vec3[] =>
    Array.from({ length: segments }, (_, i) => {
      const a = ((i + 0.5) / segments) * 2 * Math.PI;
      return [s * out, r * Math.cos(a), r * Math.sin(a)];
    });
  const half = width / 2;
  const [tread, bead] = [WHEEL_RADIUS, 0.2];
  const shoulder = tread - 0.028;

  if (!near) {
    part.band('Tyre', ring(-half, tread), ring(half, tread));
    part.cap('Tyre', ring(-half, tread), [-s, 0, 0]);
    disc(part, 'Tyre', ring(half, tread), ring(half, bead), s);
    part.cap('Rim', ring(half, bead), [s, 0, 0]);
    return part;
  }

  const inside = ring(-half + 0.03, shoulder);
  part.band('Tyre', inside, ring(-half + 0.045, tread));
  part.band('Tyre', ring(-half + 0.045, tread), ring(half - 0.045, tread));
  part.band('Tyre', ring(half - 0.045, tread), ring(half - 0.01, shoulder));
  disc(part, 'Tyre', inside, ring(-half + 0.02, bead), -s);
  part.cap('Tyre', ring(-half + 0.02, bead), [-s, 0, 0]);

  // Outer wall, with two arcs of paint where the maker's name would be.
  const [paintOut, paintIn] = [ring(half, 0.282), ring(half + 0.002, 0.25)];
  disc(part, 'Tyre', ring(half - 0.01, shoulder), paintOut, s);
  disc(part, (i) => (i % (segments / 2) < 6 ? 'TyreMark' : 'Tyre'), paintOut, paintIn, s);
  disc(part, 'Tyre', paintIn, ring(half - 0.005, bead), s);

  // Rim: a bright lip, a dish, then five spokes and the wheel nut.
  const lip = ring(half - 0.012, bead - 0.018);
  disc(part, 'Rim', ring(half - 0.005, bead), lip, s);
  const dish = ring(half - 0.085, bead - 0.035);
  part.band('Rim', lip, dish, true);
  disc(part, (i) => (i % 4 < 2 ? 'Rim' : 'Tyre'), dish, ring(half - 0.06, 0.05), s);
  part.band('Rim', ring(half - 0.06, 0.05), ring(half - 0.03, 0.032));
  part.cap('Rim', ring(half - 0.03, 0.032), [s, 0, 0]);
  return part;
}

/** The flat or dished band between two rings round the same axle, seen from outside (s = 1) or inside. */
export function disc(part: Part, material: string | ((side: number) => string), a: Vec3[], b: Vec3[], s: number): void {
  a.forEach((p, i) => {
    const j = (i + 1) % a.length;
    part.quad(typeof material === 'string' ? material : material(i), p, a[j]!, b[j]!, b[i]!, [s, 0, 0]);
  });
}

export function openWheelCar(chassis: Chassis, detail: Detail): CarNode[] {
  const corner = (name: string, s: 1 | -1, axle: typeof FRONT): CarNode => ({
    name,
    part: wheel(s, axle.width, detail),
    at: [s * axle.x, WHEEL_RADIUS, axle.z - CENTRE],
  });
  return [
    { name: 'Body', part: body(SHAPES[chassis], detail) },
    corner('Wheel_FL', 1, FRONT),
    corner('Wheel_FR', -1, FRONT),
    corner('Wheel_RL', 1, REAR),
    corner('Wheel_RR', -1, REAR),
  ];
}
