/** The old endurance pits at Spa, from RallyX Manager (src/track/landmarks.ts). */
import { hash2, type Site, type V3 } from './build';
import { GLASS, WHITE } from './stands';

const RED = '#c4262b';
const STEEL = '#dc3036';
const BAY = 9;
const FLOOR = 3.5;
/** How far the balconies stand out over the pit lane. */
export const LEAN = 2.4;

/**
 * A long, uneven terrace stepping down the hill beside the road. Open garages at the bottom, balconies
 * on red steel frames above, and a taller tower with a brown roof part-way along.
 */
export function oldPits(s: Site, length: number, depth: number, people: V3[], rng: () => number): void {
  const bays = Math.floor(length / BAY);
  const tower = Math.floor(bays * 0.42);
  const lean = 1.6;
  const crowd = (u0: number, u1: number, v: number, y: number, fill: number) => {
    for (let u = u0 + 0.6; u < u1 - 0.4; u += 0.8) if (rng() <= fill) people.push(s.p(u, v, y));
  };
  for (let k = 0; k < bays; k++) {
    const [u0, u1, um] = [k * BAY, (k + 1) * BAY, (k + 0.5) * BAY];
    const g = s.ground(u0, u1, -lean, depth);
    const y = g.hi;
    const base = y - g.lo + 0.5;
    const last = k >= bays - 2;
    const isTower = k === tower || k === tower + 1;
    const floors = isTower ? 5 : last ? 3 : 2 + (hash2(k >> 1, 17) > 0.45 ? 1 : 0);

    // Garages: white piers, a dark opening with a shutter half down, and a number board.
    s.box(um, depth / 2 + 1, g.lo - 0.5, [BAY, depth - 2, base + FLOOR], '#bab7b0');
    s.box(um, 1.9, y, [BAY - 1.2, 0.3, FLOOR - 0.7], '#1e2023');
    s.box(um, 1.7, y + 1.9 + hash2(k, 3) * 0.6, [BAY - 1.2, 0.2, 0.9], hash2(k, 5) > 0.5 ? '#c9ccce' : '#9aa0a5');
    for (const u of [u0 + 0.3, u1 - 0.3]) s.box(u, 1.4, g.lo - 0.5, [0.6, 1.2, base + FLOOR], WHITE);
    s.box(um, 1.2, y + FLOOR - 0.7, [BAY, 0.5, 0.7], WHITE);
    s.box(um, 0.9, y + FLOOR - 0.62, [1.4, 0.15, 0.5], k % 2 ? RED : '#1d3f73');

    for (let f = 1; f < floors; f++) {
      const yf = y + f * FLOOR;
      const v0 = isTower ? -lean - 0.6 : -lean + (f - 1) * 0.7;
      s.box(um, (v0 + depth) / 2, yf, [BAY, depth - v0, 0.3], '#c9c6bf', '#a5a29b');
      s.box(um, v0, yf - 0.1, [BAY, 0.2, 0.5], f % 2 ? WHITE : STEEL);
      for (const h of [0.55, 1.05]) s.box(um, v0 + 0.05, yf + 0.3 + h, [BAY, 0.09, 0.09], STEEL);
      // Glazed rooms behind the balcony. Some bays are an open terrace instead.
      const room = v0 + 3;
      const open = !isTower && !last && f === floors - 1 && hash2(k, 29) > 0.55;
      if (!open) {
        const walls = isTower ? '#b04a43' : '#c3c5c4';
        s.box(um, (room + depth) / 2, yf + 0.3, [BAY, depth - room, FLOOR - 0.3], walls);
        s.box(um, room - 0.08, yf + 0.9, [BAY - 0.8, 0.15, FLOOR - 1.5], GLASS);
      } else if (hash2(k, 31) > 0.4) {
        const c = yf + 0.3;
        for (const u of [u0 + 1.2, u1 - 1.2])
          for (const v of [v0 + 1, depth - 2]) s.box(u, v, c, [0.12, 0.12, 2.5], '#d5d7d8');
        s.hipRoof([u0 + 0.7, u1 - 0.7], [v0 + 0.5, depth - 1.5], c + 2.5, 1.2, 3, '#f7f7f4');
      }
      crowd(u0, u1, v0 + 0.8, yf + 0.3, isTower ? 0.35 : 0.6);
      if (open) crowd(u0, u1, v0 + 2.2, yf + 0.3, 0.4);
    }

    // The red steel frame that carries the balconies.
    const H = floors * FLOOR;
    const vf = -lean - (isTower ? 0.7 : 0.1);
    for (const u of [u0, u1]) s.box(u, vf, g.lo - 0.5, [0.32, 0.32, base + H], STEEL);
    for (let f = 1; f <= floors; f++) s.box(um, vf, y + f * FLOOR - 0.45, [BAY, 0.24, 0.24], STEEL);
    if (k % 3 === 0 || isTower)
      for (let f = isTower ? 1 : floors - 1; f < floors; f++) {
        s.beam([u0, vf, y + f * FLOOR], [u1, vf, y + (f + 1) * FLOOR - 0.4], 0.16, STEEL);
        s.beam([u1, vf, y + f * FLOOR], [u0, vf, y + (f + 1) * FLOOR - 0.4], 0.16, STEEL);
      }

    if (isTower) {
      if (k !== tower) continue;
      s.box(u1, (vf + depth) / 2, y + H, [BAY * 2 + 2, depth - vf + 2, 0.5], WHITE, '#8d6a4e');
      s.hipRoof([u0 - 1.6, u1 + BAY + 1.6], [vf - 1.6, depth + 1.2], y + H + 0.5, 2.2, BAY, '#8d6a4e');
    } else if (last) {
      s.box(um, depth / 2 - 0.5, y + H, [BAY + 0.4, depth + 3, 0.4], '#3a3c40', '#2f3134');
    } else if (hash2(k, 29) <= 0.55) {
      const dark = hash2(k >> 1, 8) > 0.5;
      const roof = dark ? '#43464a' : '#eceeef';
      s.box(um, depth / 2 - 0.4, y + H, [BAY + 0.1, depth + 2.4, 0.35], dark ? '#55585c' : '#dfe1e2', roof);
    }
  }
}
