/** Where everything stands around the speedways. looks.ts gives each its look, speedway.ts builds it. */
import type { Barriers, Side, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import autoClub from '../../../../tracks/grounds/auto-club-oval.json';
import charlotte from '../../../../tracks/grounds/charlotte-oval.json';
import chicagoland from '../../../../tracks/grounds/chicagoland-oval.json';
import michigan from '../../../../tracks/grounds/michigan-oval.json';
import milwaukee from '../../../../tracks/grounds/milwaukee-oval.json';
import type { FlatBuilder } from './build';
import { buildCharlotte, paintCharlotte } from './charlotte';
import type { Room } from './room';
import { buildRoval, paintRoval } from './roval';

/** What tracks/source/grounds.py found on the map, or in the laser survey. */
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
  /** Its seats, if they have another colour than the rest. */
  seats?: string;
  /** How far a roof reaches forward from its back (m). */
  roof?: number;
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

/** Suites and race control, on top of the stand: how far it is from the middle of the road, and its size (m). */
export interface Tower {
  from: number;
  to: number;
  near: number;
  depth: number;
  height: number;
  colour: string;
  /** The colour of the board on its roof. Without it there is neither a board nor a mast. */
  sign?: string;
}

export interface Speedway {
  grounds: Grounds;
  stands: readonly Stand[];
  /** Seats that nobody sits on, and the front of the stands. */
  seats: string;
  front: string;
  towers: readonly Tower[];
  lots: readonly Lot[];
  /** The colours of the service roads, and of what parks along those outside: share of the pitches that are taken. */
  lane: string;
  along: number;
  /** What no other speedway has. It goes first, and takes its room. */
  own?: (track: Track, faces: FlatBuilder, room: Room, heightAt: (x: number, z: number) => number, barriers: Barriers) => void;
  /** What is painted on the ground beside the road. `real` is the track as it is raced, if that isn't the oval alone. */
  paint?: (track: Track, real: Track) => THREE.Mesh[];
  /** Its garages are among the real buildings: no row of them along the pit lane. */
  garages?: false;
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
  towers: [{ from: -45, to: 48, near: 40, depth: 21, height: 36, colour: '#e9ebec', sign: '#c93434' }],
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
  towers: [{ from: -18, to: 34, near: 45, depth: 11, height: 30, colour: '#e4e6e7', sign: '#1f56a8' }],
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

/** As in the 2013 laser survey: one stand along the whole front, its suites bent with the wall in four pieces. */
const AUTO_CLUB: Speedway = {
  grounds: autoClub,
  stands: [{ from: 2714 - 3229, to: 612, depth: [[400, 48], [460, 45], [540, 42], [612, 42]], rake: 0.42 }],
  seats: '#8c97a8',
  front: '#e8eaeb',
  towers: [
    ...[-129, -64, 1, 66].map((from) => ({ from, to: from + 64, near: 47, depth: 14, height: 37, colour: '#e6e4dc', sign: from === 1 ? '#c93434' : undefined })),
    { from: 2758 - 3229, to: 2790 - 3229, near: 59, depth: 11, height: 37, colour: '#d9d6cb' },
  ],
  lots: [
    // Everything outside is paved, and used for parking.
    { from: -540, to: 640, side: 1, near: 12, far: 216, ground: TARMAC },
    { from: 640, to: 1060, side: 1, near: 45, far: 120, ground: TARMAC },
    { from: 1960, to: 2690, side: 1, near: 42, far: 185, ground: TARMAC },
    { from: -520, to: 600, side: 1, near: 142, far: 214, what: 'cars', full: 0.7 },
    { from: 480, to: 660, side: 1, near: 64, far: 142, what: 'cars', full: 0.6 },
    // The wide tarmac inside the back straight.
    { from: 1290, to: 1960, side: -1, near: 12, far: 50, ground: TARMAC },
    // The paddock: haulers between the garages, cars behind them, campers on the other half.
    { from: -440, to: 480, side: -1, near: 70, far: 335, ground: TARMAC },
    { from: 20, to: 360, side: -1, near: 130, far: 228, what: 'trucks', full: 0.75 },
    { from: 40, to: 480, side: -1, near: 238, far: 302, what: 'cars', full: 0.7 },
    { from: -400, to: -20, side: -1, near: 130, far: 330, what: 'campers', full: 0.75 },
    // Campers on the grass between the roads of the infield course.
    { from: 1250, to: 2000, side: -1, near: 92, far: 200, what: 'campers', full: 0.6 },
  ],
  lane: TARMAC,
  along: 0,
};

/** As in the 2014 laser survey. */
const CHICAGOLAND: Speedway = {
  grounds: chicagoland,
  stands: [{ from: 2214 - 2470, to: 248, depth: 65, rake: 0.49 }],
  seats: '#7f8b9a',
  front: '#e8eaeb',
  towers: [
    { from: -50, to: 52, near: 60, depth: 17, height: 49, colour: '#e3e5e6', sign: '#c93434' },
    { from: -34, to: 0, near: 77, depth: 11, height: 56, colour: '#d5d8da' },
  ],
  lots: [
    // Behind the stand.
    { from: -290, to: 290, side: 1, near: 12, far: 110, ground: TARMAC },
    { from: -290, to: 290, side: 1, near: 125, far: 260, what: 'cars', full: 0.65 },
    { from: 1000, to: 1640, side: 1, near: 55, far: 190, what: 'cars', full: 0.45 },
    // The paddock with the garages, then campers all over the grass.
    { from: -330, to: 330, side: -1, near: 60, far: 290, ground: TARMAC },
    { from: -330, to: 330, side: -1, near: 150, far: 290, what: 'trucks', full: 0.6 },
    { from: 330, to: 2140, side: -1, near: 66, far: 300, what: 'campers', full: 0.7 },
  ],
  lane: TARMAC,
  along: 0.4,
};

/**
 * Along the front and round turns 1 and 4 as on the aerial photo of 2025. The purple stand all the way to turn 3 and the
 * black one out of turn 2 are from the older picture Luke sent: they are gone now. How steep they all are is a guess.
 */
const CHARLOTTE: Speedway = {
  grounds: charlotte,
  stands: [
    { from: 1715 - 2359, to: -309, depth: [[-640, 33], [-487, 38], [-345, 38], [-315, 30]], rake: 0.45, seats: '#75649b' },
    { from: -305, to: 310, depth: [[165, 44], [175, 48]], rake: 0.45 },
    { from: 330, to: 430, depth: 28, rake: 0.45 },
    { from: 434, to: 700, depth: 28, rake: 0.42 },
    { from: 745, to: 1050, depth: [[745, 34], [800, 40]], rake: 0.55, seats: '#33363c', roof: 11 },
    { from: 1058, to: 1145, depth: 14, rake: 0.4, seats: '#a5726d' },
  ],
  seats: '#a9adb3',
  front: '#e8eaeb',
  towers: [
    ...[-150, -75, 0].map((from) => ({ from, to: from + 74, near: 45, depth: 11, height: 28, colour: '#e9ebec', sign: from === 0 ? '#2f6fb8' : undefined })),
    { from: 118, to: 168, near: 45, depth: 11, height: 28, colour: '#e9ebec' },
    { from: 330, to: 380, near: 32, depth: 9, height: 19, colour: '#dfe1e2' },
    { from: 381, to: 430, near: 32, depth: 9, height: 19, colour: '#dfe1e2' },
  ],
  lots: [
    // Behind the stands.
    { from: -640, to: 320, side: 1, near: 12, far: 80, ground: TARMAC },
    { from: 320, to: 700, side: 1, near: 12, far: 52, ground: TARMAC },
    { from: -560, to: 300, side: 1, near: 92, far: 200, what: 'cars', full: 0.65 },
    { from: 1230, to: 1690, side: 1, near: 40, far: 170, what: 'campers', full: 0.6 },
    // The woods all round.
    { from: 760, to: 1230, side: 1, near: 170, far: 245, what: 'trees', full: 0.8 },
    { from: 1230, to: 1720, side: 1, near: 178, far: 265, what: 'trees', full: 0.8 },
    { from: 340, to: 760, side: 1, near: 150, far: 215, what: 'trees', full: 0.6 },
    // The paddock, then campers on the grass between the roads of the infield.
    { from: -240, to: 215, side: -1, near: 66, far: 215, ground: TARMAC },
    { from: 40, to: 215, side: -1, near: 100, far: 205, what: 'trucks', full: 0.75 },
    { from: -165, to: -90, side: -1, near: 100, far: 205, what: 'trucks', full: 0.75 },
    { from: -60, to: -15, side: -1, near: 114, far: 205, what: 'cars', full: 0.7 },
    { from: 330, to: 1000, side: -1, near: 60, far: 260, what: 'campers', full: 0.7 },
    { from: 1000, to: 1500, side: -1, near: 60, far: 170, what: 'campers', full: 0.7 },
    { from: 1500, to: 1990, side: -1, near: 60, far: 200, what: 'campers', full: 0.55 },
  ],
  lane: TARMAC,
  along: 0.3,
  own: (track, faces, room, heightAt) => buildCharlotte(track, faces, room, heightAt),
  paint: (track) => paintCharlotte(track),
  garages: false,
};

/** The same, around the road course. All of it is measured along the oval, not along the lap. */
/** Where the chicane comes back onto the front straight. The grass and the pit wall start there. */
const CHICANE = -84;
const ROVAL: Speedway = {
  ...CHARLOTTE,
  own: (track, faces, room, heightAt, barriers) => {
    buildRoval(track, barriers.right, faces, room, heightAt);
    buildCharlotte(track, faces, room, heightAt, CHICANE);
  },
  paint: (track, real) => [...paintCharlotte(track, CHICANE), ...paintRoval(track, real)],
};

export const SPEEDWAYS: Record<string, Speedway> = {
  'michigan-oval': MICHIGAN,
  'milwaukee-oval': MILWAUKEE,
  'auto-club-oval': AUTO_CLUB,
  'chicagoland-oval': CHICAGOLAND,
  'charlotte-oval': CHARLOTTE,
  'charlotte-roval': ROVAL,
};
