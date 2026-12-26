/** What stands around a circuit: the paddock, flags, houses and the like. From RallyX Manager (src/track/). */
import { hash2, type FlatBuilder, type Site, type V3 } from './build';
import { GLASS, WHITE } from './stands';

type Rng = () => number;
type HeightAt = (x: number, z: number) => number;

/** Two rows of white pagoda tents. */
export function tents(s: Site, length: number, depth: number): void {
  for (let u = 3; u < length; u += 6.5)
    for (let v = 3; v < depth; v += 6.5) {
      const y = s.g(u, v);
      s.box(u, v, y - 0.5, [5.4, 5.4, 3], '#e9eaea');
      s.hipRoof([u - 3, u + 3], [v - 3, v + 3], y + 2.5, 2.4, 0, '#fafaf7');
    }
}

/** Team trucks side by side, tails towards the garages. */
export function trucks(s: Site, length: number, paints: readonly string[], rng: Rng): void {
  for (let u = 2; u < length; u += 4.6) {
    if (rng() < 0.18) continue;
    const y = s.g(u, 7);
    const paint = paints[Math.floor(rng() * paints.length)]!;
    s.box(u, 5.8, y + 0.2, [2.6, 10.5, 3.6], paint, '#f1f1ee');
    s.box(u, 12.5, y + 0.2, [2.5, 2.2, 2.9], paint);
  }
}

const CARS = ['#e9e9e6', '#e9e9e6', '#c4c8cb', '#8a8f94', '#2c2f33', '#2c2f33', '#b3312d', '#2f5796', '#6d7a4c'];

/** Parked cars side by side, with a van here and there. */
export function parked(s: Site, length: number, rng: Rng): void {
  for (let u = 1.3; u < length; u += 2.7) {
    if (rng() < 0.22) continue;
    const y = s.g(u, 2.5);
    const van = rng() < 0.14;
    const paint = van ? CARS[0]! : CARS[Math.floor(rng() * CARS.length)]!;
    const v = 2.5 + (rng() - 0.5) * 0.5;
    s.box(u, v, y + 0.25, [1.8, van ? 5 : 4.3, van ? 1 : 0.65], paint);
    s.box(u, v + (van ? 0.3 : 0.2), y + (van ? 1.25 : 0.9), [1.6, van ? 4.2 : 2.3, van ? 0.9 : 0.55], van ? paint : '#3a444d', paint);
  }
}

/** Tall feather flags in a row, leaning a little in the wind. */
export function flags(s: Site, length: number, cloths: readonly string[]): void {
  for (let u = 0, k = 0; u <= length; u += 7, k++) {
    const y = s.g(u, 0);
    const lean = 0.35 + hash2(k, 7) * 0.5;
    s.box(u, 0, y - 0.3, [0.09, 0.09, 6.4], '#d5d7d8');
    const q = (o: number, h: number) => s.p(u + lean * (h / 6.2) + o, 0, y + h);
    const [a, b, c, d] = [q(0.05, 1.7), q(1.05, 1.9), q(1.15, 5.4), q(0.05, 6.1)];
    s.faces.quad(a, b, c, d, cloths[k % cloths.length]!);
  }
}

/** A tall floodlight mast. Its lamps look along -v. */
export function floodlight(s: Site, height: number): void {
  const y = s.g(0, 0);
  s.box(0, 0, y - 0.5, [0.62, 0.62, height * 0.55], '#9ba0a6');
  s.box(0, 0, y + height * 0.55 - 0.5, [0.4, 0.4, height * 0.45 + 0.5], '#a7acb1');
  s.box(0, -0.3, y + height - 1.6, [4.4, 0.25, 3.4], '#2c2f34');
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++)
      s.box((i - 1.5) * 1.05, -0.46, y + height - 1.45 + row * 1.05, [0.84, 0.08, 0.8], '#eef1f4');
}

/** The half-timbered house by Eau Rouge: white walls, dark beams and a big steep slate roof. */
export function timberedHouse(s: Site, length: number, depth: number): void {
  const g = s.ground(0, length, 0, depth);
  const base = g.hi + 1;
  s.box(length / 2, depth / 2, g.lo - 0.5, [length + 3, depth + 3, base - g.lo + 0.5], '#6f6a63', '#8d877e');
  const H = 5.6;
  s.box(length / 2, depth / 2, base, [length, depth, H], '#f3f1ea');
  const beam = '#2f2925';
  for (const v of [-0.06, depth + 0.06]) {
    for (let i = 0; i <= 7; i++) s.box((i * length) / 7, v, base, [0.3, 0.14, H], beam);
    for (const h of [0, 2.7, H - 0.3]) s.box(length / 2, v, base + h, [length, 0.14, 0.3], beam);
    for (const f of [0.22, 0.5, 0.78]) s.box(length * f, v, base + 0.7, [1.5, 0.16, 1.6], GLASS);
  }
  for (const u of [-0.06, length + 0.06]) {
    for (let i = 0; i <= 5; i++) s.box(u, (i * depth) / 5, base, [0.14, 0.3, H], beam);
    for (const h of [0, 2.7, H - 0.3]) s.box(u, depth / 2, base + h, [0.14, depth, 0.3], beam);
  }
  s.hipRoof([-1.2, length + 1.2], [-1.2, depth + 1.2], base + H, 6.6, length * 0.42, '#4b4f55');
  s.box(length * 0.32, depth * 0.62, base + H + 3, [1, 1, 5], '#7b5a4a');
}

/** An alpine farmhouse: a whitewashed ground floor, timber above under a wide gable, and geraniums on the balcony. */
export function farmhouse(s: Site, length: number, depth: number): void {
  const g = s.ground(0, length, 0, depth);
  const timber = ['#6b452b', '#7a5132', '#5c3b26'][Math.floor(hash2(Math.round(s.frame.x), 3) * 3)]!;
  const mid = length / 2;
  const floor = g.hi + 2.4;
  s.box(mid, depth / 2, g.lo - 0.5, [length, depth, floor - g.lo + 0.5], '#ece7dc');
  const eaves = floor + 3.1;
  s.box(mid, depth / 2, floor, [length + 0.5, depth + 0.4, eaves - floor], timber);
  const ridge = eaves + length * 0.27;
  s.faces.tri(s.p(-0.25, -0.2, eaves), s.p(length + 0.25, -0.2, eaves), s.p(mid, -0.2, ridge), timber);
  const back = depth + 0.2;
  s.faces.tri(s.p(length + 0.25, back, eaves), s.p(-0.25, back, eaves), s.p(mid, back, ridge), timber);
  const over = 1.7;
  const drop = (over + 0.25) * ((ridge - eaves) / (length / 2 + 0.25));
  const [v0, v1] = [-2.1, depth + 1.2];
  for (const [edge, slate] of [
    [-over, '#5e554e'],
    [length + over, '#544c46'],
  ] as const) {
    const [a, b] = [s.p(edge, v0, eaves - drop + 0.45), s.p(mid, v0, ridge + 0.45)];
    const [c, d] = [s.p(mid, v1, ridge + 0.45), s.p(edge, v1, eaves - drop + 0.45)];
    // Both slopes face up.
    if (edge < 0) s.faces.quad(d, c, b, a, slate);
    else s.faces.quad(a, b, c, d, slate);
    for (const v of [v0, v1])
      s.faces.quad(
        s.p(edge, v, eaves - drop),
        s.p(mid, v, ridge),
        s.p(mid, v, ridge + 0.45),
        s.p(edge, v, eaves - drop + 0.45),
        '#8a6240',
      );
  }
  s.box(mid, -0.75, floor - 0.1, [length - 0.6, 1.5, 0.18], '#7d5636');
  s.box(mid, -1.45, floor, [length - 0.6, 0.12, 0.95], '#8a6240');
  s.box(mid, -1.6, floor + 0.8, [length - 1.2, 0.3, 0.32], '#cf2f35');
  const windows = Math.max(2, Math.round(length / 4.5));
  for (let k = 0; k < windows; k++) {
    const u = ((k + 0.5) * length) / windows;
    s.box(u, -0.26, floor + 1, [1.3, 0.12, 1.4], WHITE);
    s.box(u, -0.32, floor + 1.15, [1, 0.12, 1.1], GLASS);
    s.box(u, -0.06, g.hi + 0.7, [1.1, 0.12, 1.1], GLASS);
  }
}

/** A village church: a white nave under a steep roof, and a square tower with a pointed spire. */
export function church(s: Site, length: number, depth: number): void {
  const g = s.ground(-6, length, 0, depth);
  const y = g.hi;
  s.box(length / 2, depth / 2, g.lo - 0.5, [length, depth, y - g.lo + 7.5], '#f1efe8');
  const [eaves, ridge] = [y + 7, y + 13];
  const [a, b] = [s.p(-0.4, depth / 2, ridge), s.p(length + 0.6, depth / 2, ridge)];
  s.faces.quad(s.p(length + 0.6, -0.8, eaves), s.p(-0.4, -0.8, eaves), a, b, '#6d5a4c');
  s.faces.quad(s.p(-0.4, depth + 0.8, eaves), s.p(length + 0.6, depth + 0.8, eaves), b, a, '#7a6656');
  for (const u of [0, length])
    s.faces.tri(s.p(u, 0, eaves), s.p(u, depth, eaves), s.p(u, depth / 2, ridge), '#f1efe8');
  for (let u = 4; u < length - 1; u += 4.2)
    for (const v of [-0.05, depth + 0.05]) s.box(u, v, y + 2.2, [1.1, 0.14, 3.2], GLASS);
  const [T, H] = [5.4, 19];
  s.box(-T / 2, depth / 2, g.lo - 0.5, [T, T, y - g.lo + H + 0.5], '#f5f3ec');
  for (const v of [depth / 2 - T / 2 - 0.05, depth / 2 + T / 2 + 0.05])
    s.box(-T / 2, v, y + H - 7.5, [2.4, 0.14, 2.4], '#23384f');
  s.hipRoof([-T - 0.5, 0.5], [depth / 2 - T / 2 - 0.5, depth / 2 + T / 2 + 0.5], y + H, 15, 0, '#7f3b2f');
}

/** A white wheel `d` m across with cabins all around, on two pairs of splayed legs. */
export function ferrisWheel(s: Site, d: number, cabins = 42): void {
  const R = d / 2;
  const g = s.g(R, 0);
  const hub = g + R + 4.5;
  const N = cabins;
  const [white, shade] = ['#f3f4f4', '#dde1e3'];
  /** A point on the wheel: angle, radius, and distance from its middle plane. */
  const w = (k: number, r: number, v: number): V3 => {
    const a = (k / N) * 2 * Math.PI;
    return s.p(R + Math.cos(a) * r, v, hub + Math.sin(a) * r);
  };
  for (let k = 0; k < N; k++) {
    for (const v of [-1.3, 1.3]) {
      s.faces.quad(w(k, R - 0.9, v), w(k + 1, R - 0.9, v), w(k + 1, R, v), w(k, R, v), white);
      s.faces.quad(w(k, R - 3.2, v), w(k + 1, R - 3.2, v), w(k + 1, R - 2.8, v), w(k, R - 2.8, v), shade);
      s.faces.quad(w(k, R - 3, v), w(k + 0.08, R - 3, v), w(k + 1, R - 0.6, v), w(k + 0.92, R - 0.6, v), shade);
      // Spokes, from the hub out to the two sides in turn.
      if (k % 2 === (v > 0 ? 0 : 1))
        s.faces.quad(
          w(k - 0.6, 1.6, v * 1.6),
          w(k + 0.6, 1.6, v * 1.6),
          w(k + 0.045, R - 3, v),
          w(k - 0.045, R - 3, v),
          white,
        );
    }
    s.faces.quad(w(k, R, -1.3), w(k + 1, R, -1.3), w(k + 1, R, 1.3), w(k, R, 1.3), shade);
    const [x, y, z] = w(k + 0.5, R + 1.5, 0);
    s.faces.box([x, y - 1.3, z], s.yaw, [2.2, 2.4, 2.1], '#5c7280', white);
  }
  s.box(R, 0, hub - 1.7, [3.4, 7, 3.4], white);
  for (const v of [-1, 1])
    for (const u of [-1, 1]) {
      const [fu, fv, hu, hv] = [R + u * R * 0.42, v * 8.5, R + u * 0.7, v * 2.9];
      const [foot, head] = [0.85, 0.6];
      s.faces.quad(
        s.p(fu - foot, fv, g - 0.4),
        s.p(fu + foot, fv, g - 0.4),
        s.p(hu + head, hv, hub),
        s.p(hu - head, hv, hub),
        white,
      );
      s.faces.quad(
        s.p(fu, fv - foot, g - 0.4),
        s.p(fu, fv + foot, g - 0.4),
        s.p(hu, hv + head, hub),
        s.p(hu, hv - head, hub),
        shade,
      );
    }
  s.box(R, 0, g - 0.6, [R * 1.1, 20, 1.8], '#c9ccce', '#dfe1e2');
}

/** A cow grazing, brown or white. */
export function cow(faces: FlatBuilder, heightAt: HeightAt, x: number, z: number, k: number): void {
  const y = heightAt(x, z);
  const yaw = hash2(k, 17) * Math.PI * 2;
  const coat = ['#8a5a38', '#d9d2c4', '#6e4a33'][k % 3]!;
  const box = (along: number, across: number, up: number, size: V3, colour: string) =>
    faces.box(
      [
        x + Math.sin(yaw) * along + Math.cos(yaw) * across,
        y + up,
        z + Math.cos(yaw) * along - Math.sin(yaw) * across,
      ],
      yaw,
      size,
      colour,
    );
  box(0, 0, 0.7, [0.75, 0.85, 2], coat);
  box(0.1, 0, 0.72, [0.78, 0.5, 0.7], '#efebe2');
  for (const a of [-0.8, 0.8]) for (const c of [-0.26, 0.26]) box(a, c, -0.2, [0.18, 0.95, 0.18], coat);
  box(1.3, 0, hash2(k, 23) > 0.5 ? 0.15 : 0.95, [0.42, 0.5, 0.75], coat);
}

/** A date palm: a slim trunk and a crown of drooping fronds. */
export function palm(faces: FlatBuilder, heightAt: HeightAt, x: number, z: number, k: number): void {
  const y = heightAt(x, z);
  const size = 0.95 + hash2(k, 21) * 0.5;
  const turn = hash2(k, 22) * 6.3;
  const at = (a: number, r: number, up: number, across = 0): V3 => {
    const [c, s] = [Math.cos(a + turn), Math.sin(a + turn)];
    return [x + (c * r - s * across) * size, y + up * size, z + (s * r + c * across) * size];
  };
  for (let i = 0; i < 5; i++) {
    const [a, b] = [(i / 5) * Math.PI * 2, ((i + 1) / 5) * Math.PI * 2];
    faces.quad(at(b, 0.3, -0.3), at(a, 0.3, -0.3), at(a, 0.19, 7), at(b, 0.19, 7), i % 2 ? '#7d6a50' : '#8a765a');
  }
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const up = i % 2 ? 1.5 : 0.5;
    const colour = i % 3 ? '#56703a' : '#657f42';
    faces.quad(at(a, 0, 7, 0.1), at(a, 0, 7, -0.1), at(a, 1.7, 7 + up, -0.42), at(a, 1.7, 7 + up, 0.42), colour);
    faces.tri(at(a, 1.7, 7 + up, 0.42), at(a, 1.7, 7 + up, -0.42), at(a, 3.6, 4.9 + up, 0), colour);
  }
}
