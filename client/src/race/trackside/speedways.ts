/** Where everything stands around the speedways. looks.ts gives each its look, speedway.ts builds it. */
import type { Side } from 'race-manager-3d-engine';
import michigan from '../../../../tracks/grounds/michigan-oval.json';
import milwaukee from '../../../../tracks/grounds/milwaukee-oval.json';

/** What tracks/source/grounds.py found on the map. */
export interface Grounds {
  /** Height (m), 1 for a house, then x, z of each corner. */
  buildings: number[][];
  /** Width (m), 1 for a service road or a camping lane, then x, z of each point. */
  roads: number[][];
  ponds: number[][];
  trees: number[];
}

/** A stand along the outside wall. All places are metres from the start line, and may be less than 0. */
export interface Stand {
  from: number;
  to: number;
  /** How deep it is, or that at some places along it (m). */
  depth: number | readonly (readonly [s: number, depth: number])[];
  /** How much the seats rise per metre. */
  rake: number;
  /** In blocks about this long with gaps between them (m). Without it, it is one long stand. */
  block?: number;
}

/** Ground filled with rows of what people came in, beside a stretch of the lap. */
export interface Lot {
  from: number;
  to: number;
  side: Side;
  /** From how far from the middle of the road to how far (m). */
  near: number;
  far: number;
  /** Without it, it is only paved. */
  what?: 'campers' | 'cars' | 'trucks' | 'trees';
  /** How much of it is taken, 0 to 1. */
  full?: number;
  ground?: string;
}

export interface Speedway {
  grounds: Grounds;
  stands: readonly Stand[];
  /** Seats that nobody sits on, and the front of the stands. */
  seats: string;
  front: string;
  /** Suites and race control, on top of the stand: how far it is from the middle of the road, and its size (m). */
  tower: { from: number; to: number; near: number; depth: number; height: number; colour: string; sign: string };
  lots: readonly Lot[];
  /** The colours of the service roads, and of what parks along those outside: share of the pitches that are taken. */
  lane: string;
  along: number;
}

const DIRT = '#a59c85';
const TARMAC = '#8b8d8e';

/** Stands as measured in the 2017 laser survey, with the blocks round turns 3 and 4 that Luke's older photo shows and that were gone by then. */
const MICHIGAN: Speedway = {
  grounds: michigan,
  stands: [
    { from: -430, to: -116, depth: 51, rake: 0.6 },
    { from: -113, to: 342, depth: 28, rake: 0.6 },
    { from: 440, to: 532, depth: 37, rake: 0.49 },
    { from: 546, to: 822, depth: 41, rake: 0.47, block: 53 },
    { from: 2120, to: 2700, depth: 37, rake: 0.49, block: 57 },
  ],
  seats: '#84706e',
  front: '#e8eaeb',
  tower: { from: -45, to: 48, near: 40, depth: 21, height: 36, colour: '#e9ebec', sign: '#c93434' },
  lots: [
    // Under and behind the stands.
    { from: -470, to: 860, side: 1, near: 12, far: 78, ground: TARMAC },
    { from: 2110, to: 2700, side: 1, near: 12, far: 70, ground: TARMAC },
    // Cars behind the garages, then campers all over the infield.
    { from: -190, to: 260, side: -1, near: 172, far: 340, what: 'cars', full: 0.7, ground: TARMAC },
    { from: -500, to: -190, side: -1, near: 172, far: 340, what: 'campers', full: 0.8, ground: DIRT },
    { from: 260, to: 400, side: -1, near: 172, far: 340, what: 'campers', full: 0.8, ground: DIRT },
    { from: 400, to: 1230, side: -1, near: 62, far: 340, what: 'campers', full: 0.8, ground: DIRT },
    { from: 1230, to: 2020, side: -1, near: 58, far: 340, what: 'campers', full: 0.8, ground: DIRT },
    { from: 2020, to: 2735, side: -1, near: 62, far: 340, what: 'campers', full: 0.8, ground: DIRT },
    { from: -430, to: 390, side: 1, near: 78, far: 150, what: 'cars', full: 0.6, ground: TARMAC },
    { from: 850, to: 1100, side: 1, near: 60, far: 120, what: 'cars', full: 0.6, ground: DIRT },
    { from: 2110, to: 2700, side: 1, near: 70, far: 118, what: 'cars', full: 0.6, ground: DIRT },
  ],
  lane: DIRT,
  along: 0.55,
};

/** Stands as measured in the 2017 laser survey, and the trees along the street behind the back straight. */
const MILWAUKEE: Speedway = {
  grounds: milwaukee,
  stands: [
    { from: 1441 - 1662, to: 122, depth: [[-221, 21], [-187, 28], [-162, 31], [-137, 36], [-110, 41], [122, 42]], rake: 0.5 },
    { from: 130, to: 250, depth: 21, rake: 0.4, block: 36 },
    { from: 250, to: 335, depth: 30, rake: 0.38, block: 40 },
    { from: 1322 - 1662, to: 1436 - 1662, depth: 21, rake: 0.42, block: 34 },
  ],
  seats: '#b9bec4',
  front: '#1f56a8',
  tower: { from: -18, to: 34, near: 45, depth: 11, height: 30, colour: '#e4e6e7', sign: '#1f56a8' },
  lots: [
    // The fairground behind the stands, with its halls.
    { from: -380, to: 420, side: 1, near: 13, far: 330, ground: TARMAC },
    { from: 130, to: 420, side: 1, near: 60, far: 240, what: 'cars', full: 0.7 },
    { from: -240, to: 220, side: -1, near: 62, far: 140, what: 'trucks', full: 0.7, ground: TARMAC },
    { from: 220, to: 560, side: -1, near: 42, far: 140, what: 'cars', full: 0.75, ground: TARMAC },
    { from: 560, to: 1000, side: -1, near: 48, far: 140, what: 'cars', full: 0.75, ground: TARMAC },
    { from: 1000, to: 1420, side: -1, near: 48, far: 140, what: 'campers', full: 0.6, ground: TARMAC },
    { from: 430, to: 1010, side: 1, near: 56, far: 78, what: 'trees', full: 0.85 },
    { from: 560, to: 990, side: 1, near: 22, far: 50, what: 'cars', full: 0.7 },
  ],
  lane: TARMAC,
  along: 0,
};

export const SPEEDWAYS: Record<string, Speedway> = { 'michigan-oval': MICHIGAN, 'milwaukee-oval': MILWAUKEE };
