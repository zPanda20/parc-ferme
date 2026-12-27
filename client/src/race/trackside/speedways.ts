/** Where everything stands around the speedways. looks.ts gives each its look, speedway.ts builds it. */
import type { Barriers, Side, Track } from 'race-manager-3d-engine';
import type * as THREE from 'three';
import autoClub from '../../../../tracks/grounds/auto-club-oval.json';
import charlotte from '../../../../tracks/grounds/charlotte-oval.json';
import chicagoland from '../../../../tracks/grounds/chicagoland-oval.json';
import kansas from '../../../../tracks/grounds/kansas-oval.json';
import lasVegas from '../../../../tracks/grounds/las-vegas-oval.json';
import michigan from '../../../../tracks/grounds/michigan-oval.json';
import milwaukee from '../../../../tracks/grounds/milwaukee-oval.json';
import talladega from '../../../../tracks/grounds/talladega-oval.json';
import type { GroundShape } from '../ground';
import type { FlatBuilder, V3 } from './build';
import { BRISTOL } from './bristol';
import { buildCharlotte, paintCharlotte } from './charlotte';
import { DOVER } from './dover';
import { HOMESTEAD } from './homestead';
import { POCONO } from './pocono';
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

/** One number all the way, or that at some places along the lap: metres from the start line, and the number there. */
export type Along = number | readonly (readonly [s: number, value: number])[];

/** A stand along the outside wall. All places are metres from the start line, and may be less than 0. */
export interface Stand {
  from: number;
  to: number;
  /** How deep it is, or that at some places along it (m). */
  depth: Along;
  /** How much the seats rise per metre. */
  rake: number;
  /** Where the front row is, from the middle of the road, or that at some places along it (m). Without it, right behind the wall. */
  near?: Along;
  /** How far the front row is above the middle of the road (m). Without it, just above the foot of the wall. */
  low?: number;
  /** Seats in a chequered pattern, with fewer people on them so that it shows. Two colours. */
  checks?: readonly [string, string];
  /** How far behind the wall it starts, and how high its front row is above the foot of the wall (m). Without it, it starts at the wall. */
  back?: readonly [behind: number, up: number];
  /** Built into a building of its own: without a frame of its own to stand on, or lamps. */
  builtIn?: boolean;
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
  /** Size of the pieces of paving (m): smaller where the ground is a bank, or it would show through. */
  piece?: number;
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

/** What a speedway's own landmarks are built with. */
export interface Kit {
  track: Track;
  steel: FlatBuilder;
  /** What lies flat. */
  ground: FlatBuilder;
  /** The lap and the pits alone. */
  lap: Room;
  barriers: Barriers;
  /** The same with all that stands there so far. */
  room: Room;
  heightAt: (x: number, z: number) => number;
  /** Puts a sponsor board there, or a word on the ground. The corners go round from the bottom left, as it is read. */
  sign: (corners: readonly [V3, V3, V3, V3], name: number, part?: readonly [from: number, to: number]) => void;
}

/** The grass between the front straight and the pit lane. */
export interface Lawn {
  from: number;
  to: number;
  shades: readonly [string, string];
  /** Stretches in other colours, in turn every so many metres. */
  painted?: readonly { from: number; to: number; shades: readonly [string, string]; every: number }[];
  /** Painted on it: a word, or an oval with a ring round it. How long it is (m), and what it is painted in. */
  signs: readonly { at: number; word?: string; size: number; colours: readonly [string, string] }[];
}

export interface Speedway {
  grounds: Grounds;
  stands: readonly Stand[];
  /** Seats that nobody sits on, and the front of the stands. */
  seats: string;
  front: string;
  towers: readonly Tower[];
  /** No lamps on the stands: they don't race at night there. */
  dark?: boolean;
  lots: readonly Lot[];
  lawn?: Lawn;
  /** The colours of the service roads, and of what parks along those outside: share of the pitches that are taken. */
  lane: string;
  along: number;
  /** What stands far from the lap is drawn with fewer faces. */
  light?: boolean;
  /** The same for all that is parked outside, where races are never seen from near it. */
  plainOutside?: boolean;
  /** Builds what only this speedway has. It takes its own room, before anything is parked. */
  landmarks?: (kit: Kit) => void;
  /** Its ground, if it isn't grass all over. */
  ground?: (track: Track, grass: THREE.Color) => GroundShape;
  /** What is painted on the ground beside the road. `real` is the track as it is raced, if that isn't the oval alone. */
  paint?: (track: Track, real: Track) => THREE.Mesh[];
}

const DIRT = '#a59c85';
const TARMAC = '#8b8d8e';
const PALE = '#aaa89f';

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
 * The front stands as in the 2020 laser survey: a low tier on the bank behind the wall and a high one behind that. The chequered seats,
 * the ends of the high tier and the stand on the back straight are from Luke's older photos: they were gone by then.
 */
const TALLADEGA: Speedway = {
  grounds: talladega,
  stands: [
    { from: -1000, to: 230, near: [[-1000, 14], [-340, 14], [-120, 13], [230, 14]], low: 3, depth: [[-1000, 14], [-800, 14], [-700, 12.5], [-560, 7], [-480, 5.5], [-300, 5.5], [-200, 8], [-120, 10], [0, 13], [230, 15]], rake: 0.33, checks: ['#f4f4f1', '#1f2126'] },
    { from: -960, to: -494, near: [[-960, 32], [-835, 31], [-650, 29.5], [-560, 24], [-494, 21.5]], low: 13, depth: [[-960, 23], [-650, 23], [-560, 24], [-494, 25]], rake: 0.54 },
    { from: -492, to: -140, near: [[-492, 21.5], [-340, 21], [-230, 23.5], [-140, 28]], low: 13, depth: [[-492, 36], [-260, 36], [-235, 41], [-140, 37]], rake: 0.52 },
    { from: -138, to: 230, near: [[-138, 28], [0, 31], [230, 33]], low: 13, depth: 23, rake: 0.54 },
    { from: 1330, to: 1675, near: 20, low: 5.5, depth: 36, rake: 0.5, checks: ['#f3ecd2', '#cda649'] },
  ],
  seats: '#6f78b0',
  dark: true,
  front: '#d9dbdc',
  towers: [
    { from: -238, to: -140, near: 67, depth: 16, height: 42, colour: '#e6e8e9', sign: '#1c3f94' },
    { from: -8, to: 24, near: 56, depth: 16, height: 28, colour: '#e3e5e6', sign: '#c93434' },
  ],
  lots: [
    // Behind the stands.
    { from: -960, to: 240, side: 1, near: 60, far: 84, ground: TARMAC },
    // Between these two the stands hide the car park from every racing camera, so it isn't there.
    { from: -1050, to: -650, side: 1, near: 104, far: 176, what: 'cars', full: 0.6, ground: TARMAC },
    { from: -150, to: 230, side: 1, near: 92, far: 200, what: 'cars', full: 0.6, ground: TARMAC },
    { from: 1290, to: 1700, side: 1, near: 58, far: 98, what: 'cars', full: 0.6, ground: TARMAC },
    // The tarmac inside the back straight is as wide as a runway.
    { from: 1240, to: 2400, side: -1, near: 12, far: 40, ground: TARMAC },
    // The paddock: haulers between the garages, then cars.
    { from: -740, to: 60, side: -1, near: 90, far: 320, ground: TARMAC },
    { from: -640, to: 0, side: -1, near: 150, far: 235, what: 'trucks', full: 0.7 },
    { from: -740, to: 0, side: -1, near: 240, far: 320, what: 'cars', full: 0.6 },
    // Campers in both ends of the infield, and between the old runway and the back straight.
    { from: 330, to: 1290, side: -1, near: 52, far: 400, what: 'campers', full: 0.8 },
    { from: 2330, to: 3420, side: -1, near: 52, far: 420, what: 'campers', full: 0.8 },
    { from: 1700, to: 2150, side: -1, near: 60, far: 150, what: 'campers', full: 0.5 },
  ],
  lane: '#b39a76',
  along: 0.5,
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
  landmarks: (kit) => buildCharlotte(kit),
  paint: (track) => paintCharlotte(track),
};

/** Heights from the 2018 laser survey, places from the aerial photo taken on race day in May 2025. The stands are built into a bank, in two tiers with a walkway between. */
const KANSAS: Speedway = {
  grounds: kansas,
  stands: [
    { from: -295, to: 308, back: [6.9, 2.2], depth: 22.5, rake: 0.42 },
    { from: 311, to: 365, back: [9.9, 3.6], depth: 19, rake: 0.42 },
    { from: -258, to: 265, back: [33.9, 14.4], depth: 32, rake: 0.47 },
  ],
  seats: '#9fadc2',
  front: '#e4e2da',
  towers: [
    { from: -140, to: -24, near: 59, depth: 18, height: 34, colour: '#dfe0dc' },
    { from: -22, to: 34, near: 59, depth: 26, height: 41, colour: '#e9e9e4', sign: '#1f5fae' },
    { from: -286, to: -266, near: 76, depth: 10, height: 28, colour: '#3f7cb8' },
    { from: 246, to: 266, near: 76, depth: 10, height: 28, colour: '#3f7cb8' },
  ],
  lots: [
    // Behind the stands.
    { from: -330, to: 400, side: 1, near: 10, far: 46, ground: PALE, piece: 5 },
    { from: -330, to: 400, side: 1, near: 46, far: 130, ground: PALE },
    { from: -330, to: 330, side: 1, near: 150, far: 230, what: 'cars', full: 0.4 },
    // Round the outside: campers behind turn 1, the casino's car park, and motorhomes along the back straight and turn 4.
    { from: 470, to: 700, side: 1, near: 42, far: 104, what: 'campers', full: 0.75, ground: PALE },
    { from: 745, to: 865, side: 1, near: 62, far: 150, what: 'cars', full: 0.6, ground: TARMAC },
    { from: 1025, to: 1460, side: 1, near: 45, far: 73, what: 'campers', full: 0.85, ground: PALE },
    { from: 1530, to: 1636, side: 1, near: 14, far: 38, what: 'cars', full: 0.4, ground: PALE },
    { from: 1925, to: 2145, side: 1, near: 42, far: 66, what: 'campers', full: 0.85, ground: PALE },
    // The apron goes on as wide concrete in turn 1 and all along the back straight.
    { from: 505, to: 632, side: -1, near: 23.5, far: 54, ground: PALE },
    { from: 915, to: 1610, side: -1, near: 23.5, far: 54, ground: PALE },
    // The paddock: haulers between the four garages, cars around them, then campers.
    { from: -300, to: 290, side: -1, near: 96, far: 290, ground: PALE },
    { from: -190, to: 200, side: -1, near: 120, far: 280, what: 'trucks', full: 0.55 },
    { from: -300, to: 290, side: -1, near: 120, far: 290, what: 'cars', full: 0.5 },
    { from: 330, to: 2110, side: -1, near: 66, far: 240, what: 'campers', full: 0.8 },
  ],
  lane: PALE,
  along: 0.3,
};

const CLAY = '#b27a62';
const DESERT = '#b3a184';

/**
 * Stands as in the laser survey of 2016. The two big ones at the ends stand back, on top of the bank, as they do since the
 * seats in front of them were taken out: the photo of 2022 shows the bank painted the colour of clay there and along both ends.
 */
const LAS_VEGAS: Speedway = {
  grounds: lasVegas,
  stands: [
    { from: -188, to: 190, depth: 45, rake: 0.36 },
    { from: -445, to: -190, depth: 41, rake: 0.5, back: [34, 13.5] },
    { from: 194, to: 392, depth: 41, rake: 0.5, back: [34, 13.5] },
  ],
  seats: '#8f9db3',
  front: '#e8eaeb',
  towers: [
    // The suites over the middle stand, bent with the wall.
    ...[-168, -112, -56, 0, 56, 112].map((from) => ({ from, to: from + 55, near: 56, depth: 16, height: 26, colour: '#e6e7e8', sign: from === -56 || from === 0 ? '#c93434' : undefined })),
    { from: -325, to: -275, near: 86, depth: 11, height: 24, colour: '#dfe1e2' },
    { from: 268, to: 298, near: 86, depth: 11, height: 26, colour: '#dfe1e2' },
    // Stairs and lifts at the backs of the big ones.
    ...[-399, -203, 197, 340].map((from) => ({ from, to: from + 8, near: 88, depth: 13, height: 34, colour: '#cfd3d5' })),
  ],
  lots: [
    // The painted bank, and the terraces on top of it for people with campers.
    { from: -800, to: -190, side: 1, near: 11, far: 42, ground: CLAY },
    { from: 192, to: 430, side: 1, near: 11, far: 42, ground: CLAY },
    { from: 965, to: 1400, side: 1, near: 11, far: 38, ground: CLAY },
    { from: 1440, to: 1667, side: 1, near: 11, far: 38, ground: CLAY },
    { from: -800, to: -450, side: 1, near: 42, far: 80, what: 'campers', full: 0.8, ground: TARMAC },
    { from: 965, to: 1400, side: 1, near: 38, far: 74, what: 'campers', full: 0.85, ground: TARMAC },
    { from: 1450, to: 1660, side: 1, near: 38, far: 74, what: 'campers', full: 0.7, ground: TARMAC },
    // Behind the stands.
    { from: -188, to: 190, side: 1, near: 12, far: 112, ground: TARMAC },
    { from: -450, to: -188, side: 1, near: 42, far: 112, ground: TARMAC },
    { from: 190, to: 400, side: 1, near: 42, far: 112, ground: TARMAC },
    { from: -450, to: 400, side: 1, near: 112, far: 320, ground: TARMAC },
    { from: -430, to: 180, side: 1, near: 172, far: 316, what: 'cars', full: 0.6 },
    // The gravel lots behind the back straight.
    { from: 900, to: 1480, side: 1, near: 128, far: 330, what: 'cars', full: 0.55, ground: '#9c978c' },
    // The paddock: haulers round the garages, cars, then campers inside the turns.
    { from: -330, to: 330, side: -1, near: 84, far: 290, ground: TARMAC },
    { from: -300, to: -90, side: -1, near: 92, far: 250, what: 'trucks', full: 0.75 },
    { from: 90, to: 330, side: -1, near: 92, far: 200, what: 'trucks', full: 0.5 },
    { from: 90, to: 330, side: -1, near: 200, far: 280, what: 'cars', full: 0.7 },
    { from: 330, to: 860, side: -1, near: 46, far: 190, what: 'campers', full: 0.8, ground: TARMAC },
    { from: 1470, to: 2120, side: -1, near: 46, far: 190, what: 'campers', full: 0.75, ground: DESERT },
    { from: 960, to: 1440, side: -1, near: 60, far: 190, what: 'campers', full: 0.3, ground: DESERT },
  ],
  lawn: {
    from: -262,
    to: 262,
    shades: ['#4f8f3a', '#478435'],
    signs: [
      { at: 0, word: 'LAS VEGAS', size: 92, colours: ['#f2f1ec', '#f2f1ec'] },
      { at: -150, size: 44, colours: ['#f0bd1c', '#2d2f33'] },
      { at: 150, size: 44, colours: ['#c93434', '#f2f1ec'] },
    ],
  },
  lane: TARMAC,
  along: 0,
};

/** Where the Roval's last chicane comes back onto the front straight. The grass and the pit wall start there. */
const CHICANE = -84;

/** The same, around the road course. All of it is measured along the oval, not along the lap. */
const ROVAL: Speedway = {
  ...CHARLOTTE,
  light: true,
  landmarks: (kit) => {
    buildRoval(kit);
    buildCharlotte(kit, CHICANE);
  },
  paint: (track, real) => [...paintCharlotte(track, CHICANE), ...paintRoval(track, real)],
};

export const SPEEDWAYS: Record<string, Speedway> = {
  'michigan-oval': MICHIGAN,
  'milwaukee-oval': MILWAUKEE,
  'auto-club-oval': AUTO_CLUB,
  'chicagoland-oval': CHICAGOLAND,
  'talladega-oval': TALLADEGA,
  'kansas-oval': KANSAS,
  'bristol-oval': BRISTOL,
  'dover-oval': DOVER,
  'las-vegas-oval': LAS_VEGAS,
  'homestead-oval': HOMESTEAD,
  'pocono-oval': POCONO,
  'charlotte-oval': CHARLOTTE,
  'charlotte-roval': ROVAL,
};
