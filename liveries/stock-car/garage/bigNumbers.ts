// @ts-nocheck Copied from the livery garage (src/bigNumbers.ts) by scripts/fromGarage.ts. Change it there, not here.
/**
 * The race numbers of the Stock Cars: big, stylized and without a plate, straight on the paint. They are laid over the bodywork, so
 * they bend with it. `drawBigNumber` needs only a canvas, so a game can copy it.
 */
import * as THREE from 'three';
import { type CarTemplate, PLATE_ASPECT, type PlateSpot, type RaceCar } from 'race-manager-3d-engine/render';
import { CHAPARRAL_DIGITS } from './chaparralDigits';
import { FRAKTUR_DIGITS } from './frakturDigits';
import { GRIFO_DIGITS } from './grifoDigits';
import { NISMO } from './nismoDigits';
import { RAVEN_DIGITS } from './ravenDigits';
import { SLAB, traceOutline } from './slabDigits';
import { VARSITY } from './varsityDigits';

export const DESIGNS = { slanted: 'Slanted', rounded: 'Rounded', block: 'Block', charger: 'Charger', slab: 'Slab', mustang: 'Mustang', stinger: 'Stinger', round: 'Round', chaparral: 'Chaparral', gazoo: 'Gazoo', cobra: 'Cobra', spindle: 'Spindle', ironmile: 'Ironmile', flight: 'Flight', wave: 'Wave', works: 'Works', hrc: 'HRC', nismo: 'Nismo', crest: 'Crest', fraktur: 'Fraktur', grifo: 'Grifo', raven: 'Raven', varsity: 'Varsity', stripes: 'Stripes', copperline: 'Copperline' } as const;
export interface BigNumberStyle {
  design: keyof typeof DESIGNS;
  colour: string;
  /** The last digit of two or more in a colour of its own. */
  last?: string;
  outline: string;
  /** A second outline round the first. */
  rim?: string;
  /** A thin line down the middle of every stroke, for designs made of lines. */
  inline?: string;
  /** A hard shadow, down and to the right, unless the design says otherwise. */
  shadow?: string;
}
export const PLAIN_NUMBER: BigNumberStyle = { design: 'slanted', colour: '#ffffff', outline: '#111214' };

type Pt = [x: number, y: number];
/** Point `far` away from `a` on the way to `b`. */
const towards = (a: Pt, b: Pt, far: number): Pt => {
  const t = far / Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
};
type Digits = Record<string, { closed?: boolean; lines: Pt[][]; narrow?: number }>;
/** The middle line of every digit, 1 wide and 1 high, y downwards. The first word says whether the lines are rings. */
const DIGITS: Digits = {
  0: { closed: true, lines: [[[0, 0], [1, 0], [1, 1], [0, 1]]] },
  1: { narrow: 0.62, lines: [[[0, 0.13], [0.55, -0.07], [0.55, 1]], [[0, 1], [1.1, 1]]] },
  2: { lines: [[[0, 0.24], [0, 0], [1, 0], [1, 0.4], [0, 1], [1.04, 1]]] },
  3: { lines: [[[0, 0.2], [0, 0], [1, 0], [1, 0.47], [0.38, 0.47]], [[0.38, 0.47], [1, 0.47], [1, 1], [0, 1], [0, 0.8]]] },
  4: { lines: [[[0.02, -0.11], [0.02, 0.62], [1.1, 0.62]], [[0.76, 0.12], [0.76, 1.11]]] },
  5: { lines: [[[1.02, 0], [0.04, 0], [0.04, 0.42], [1, 0.42], [1, 1], [0, 1], [0, 0.8]]] },
  6: { lines: [[[1, 0.22], [1, 0], [0, 0], [0, 1], [1, 1], [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.04, 0], [1, 0], [1, 0.16], [0.36, 1.1]]] },
  8: { closed: true, lines: [[[0, 0.46], [0, 1], [1, 1], [1, 0.46]], [[0.07, 0.46], [0.07, 0], [0.93, 0], [0.93, 0.46]]] },
  9: { lines: [[[0, 0.78], [0, 1], [1, 1], [1, 0], [0, 0], [0, 0.54], [1, 0.54]]] },
};
/** The same with cut corners: two at opposite ends of each ring, and where a line turns. */
const MUSTANG: Digits = {
  0: { closed: true, lines: [[[0.24, 0], [1, 0], [1, 0.82], [0.76, 1], [0, 1], [0, 0.18]]] },
  1: { narrow: 0.5, lines: [[[-0.1, 0], [0.7, 0], [0.7, 1.13]]] },
  2: { lines: [[[-0.12, 0], [0.76, 0], [1, 0.18], [1, 0.47], [0.24, 0.47], [0, 0.65], [0, 1], [1.12, 1]]] },
  3: { lines: [[[-0.12, 0], [0.76, 0], [1, 0.18], [1, 0.82], [0.76, 1], [-0.12, 1]], [[0.3, 0.48], [0.9, 0.48]]] },
  4: { lines: [[[0, -0.13], [0, 0.58], [1.12, 0.58]], [[0.86, -0.13], [0.86, 1.13]]] },
  5: { lines: [[[1.12, 0], [0, 0], [0, 0.45], [0.76, 0.45], [1, 0.63], [1, 0.82], [0.76, 1], [-0.12, 1]]] },
  6: { lines: [[[1.08, 0], [0.24, 0], [0, 0.18], [0, 1], [0.76, 1], [1, 0.82], [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.12, 0], [1, 0], [1, 0.25], [0.46, 0.7], [0.46, 1.13]]] },
  8: { closed: true, lines: [[[0.24, 0], [1, 0], [1, 0.82], [0.76, 1], [0, 1], [0, 0.18]], [[0, 0.48], [1, 0.48], [1, 0.49], [0, 0.49]]] },
  9: { lines: [[[-0.08, 1], [0.76, 1], [1, 0.82], [1, 0], [0.24, 0], [0, 0.18], [0, 0.54], [1, 0.54]]] },
};
/** Hornet Sports' digits: sharp corners, but the upper left and the lower right one cut off, as on a cell of a hive. The 8 has all four cut, or it reads as a B. */
const STINGER: Digits = {
  0: { closed: true, lines: [[[0.34, 0], [1, 0], [1, 0.8], [0.66, 1], [0, 1], [0, 0.2]]] },
  2: { lines: [[[0, 0.34], [0, 0.2], [0.34, 0], [1, 0], [1, 0.36], [0, 0.72], [0, 1], [1.06, 1]]] },
  3: { lines: [[[-0.04, 0], [1, 0], [1, 0.32], [0.7, 0.48], [0.26, 0.48]], [[0.26, 0.48], [0.7, 0.48], [1, 0.64], [1, 0.8], [0.66, 1], [-0.04, 1]]] },
  5: { lines: [[[1.06, 0], [0, 0], [0, 0.42], [0.66, 0.42], [1, 0.62], [1, 0.8], [0.66, 1], [-0.04, 1]]] },
  6: { lines: [[[1, 0], [0.34, 0], [0, 0.2], [0, 1], [0.66, 1], [1, 0.8], [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.06, 0], [1, 0], [1, 0.22], [0.34, 1.11]]] },
  8: { closed: true, lines: [[[0.05, 0.47], [0, 0.6], [0, 0.82], [0.3, 1], [0.7, 1], [1, 0.82], [1, 0.6], [0.95, 0.47]], [[0.08, 0.47], [0.08, 0.18], [0.36, 0], [0.64, 0], [0.92, 0.18], [0.92, 0.47]]] },
  9: { lines: [[[0, 1], [0.66, 1], [1, 0.8], [1, 0], [0.34, 0], [0, 0.2], [0, 0.54], [1, 0.54]]] },
};
/** 23XI Racing's digits: broad, with every corner cut off a little, and a 4 whose front is one long slant. */
const FLIGHT: Digits = {
  0: { closed: true, lines: [[[0.16, 0], [0.84, 0], [1, 0.12], [1, 0.88], [0.84, 1], [0.16, 1], [0, 0.88], [0, 0.12]]] },
  2: { lines: [[[0, 0.24], [0, 0.12], [0.16, 0], [0.84, 0], [1, 0.12], [1, 0.4], [0.84, 0.52], [0.16, 0.52], [0, 0.64], [0, 1], [1.12, 1]]] },
  3: { lines: [[[0, 0.22], [0, 0.12], [0.16, 0], [0.84, 0], [1, 0.12], [1, 0.38], [0.86, 0.5], [0.34, 0.5]], [[0.34, 0.5], [0.86, 0.5], [1, 0.62], [1, 0.88], [0.84, 1], [0.16, 1], [0, 0.88], [0, 0.78]]] },
  4: { lines: [[[0.72, -0.02], [0.6, -0.02], [0, 0.58], [0, 0.72], [1.16, 0.72]], [[0.8, -0.145], [0.8, 1.13]]] },
  5: { lines: [[[1.1, 0], [0, 0], [0, 0.45], [0.84, 0.45], [1, 0.57], [1, 0.88], [0.84, 1], [0.16, 1], [0, 0.88], [0, 0.77]]] },
  6: { lines: [[[1, 0.22], [1, 0.12], [0.84, 0], [0.16, 0], [0, 0.12], [0, 0.88], [0.16, 1], [0.84, 1], [1, 0.88], [1, 0.6], [0.84, 0.48], [0, 0.48]]] },
  7: { lines: [[[-0.08, 0], [1, 0], [1, 0.24], [0.42, 0.8], [0.42, 1.13]]] },
  8: { closed: true, lines: [[[0.16, 0], [0.84, 0], [1, 0.12], [1, 0.88], [0.84, 1], [0.16, 1], [0, 0.88], [0, 0.12]], [[0, 0.49], [1, 0.49], [1, 0.5], [0, 0.5]]] },
  9: { lines: [[[0, 0.78], [0, 0.88], [0.16, 1], [0.84, 1], [1, 0.88], [1, 0.12], [0.84, 0], [0.16, 0], [0, 0.12], [0, 0.4], [0.16, 0.52], [1, 0.52]]] },
};
/** Digits made of half circles and straight bars. A second point right beside a corner keeps that corner sharp. */
const ROUND_DIGITS: Digits = {
  1: { narrow: 0.35, lines: [[[-0.4, 0], [1.099, 0], [1.1, 0], [1.1, 0.001], [1.1, 1.135]]] },
  4: { lines: [[[0.02, -0.135], [0.02, 0.62], [1.15, 0.62]], [[0.76, 0.1], [0.76, 1.135]]] },
  5: { lines: [[[1, 0], [0.001, 0], [0, 0], [0, 0.001], [0, 0.419], [0, 0.42], [0.001, 0.42], [1, 0.42], [1, 1], [0, 1], [0, 0.76]]] },
  7: { lines: [[[-0.1, 0], [0.999, 0], [1, 0], [0.9994, 0.001], [0.42, 1.09]]] },
};
/** Mugen Power's digits. Round where a letter of HRC is round, sharp on the side where its H and R are straight. */
const HRC: Digits = {
  1: { narrow: 0.5, lines: [[[-0.35, 0], [0.899, 0], [0.9, 0], [0.9, 0.001], [0.9, 1.155]]] },
  2: { lines: [[[-0.12, 0], [1, 0], [1, 0.5], [0, 0.5], [0, 0.999], [0, 1], [0.001, 1], [1.14, 1]]] },
  3: { lines: [[[-0.14, 0], [1, 0], [1, 1], [-0.14, 1]], [[0.24, 0.5], [0.96, 0.5]]] },
  4: { lines: [[[0, -0.155], [0, 0.599], [0, 0.6], [0.001, 0.6], [1.2, 0.6]], [[0.82, -0.155], [0.82, 1.155]]] },
  5: { lines: [[[1.12, 0], [0.001, 0], [0, 0], [0, 0.001], [0, 0.499], [0, 0.5], [0.001, 0.5], [1, 0.5], [1, 1], [-0.16, 1]]] },
  6: { lines: [[[1.12, 0], [0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]]] },
  7: { lines: [[[-0.14, 0], [0.919, 0], [0.92, 0], [0.9195, 0.001], [0.44, 1.13]]] },
  8: { closed: true, lines: [[[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0.49], [1, 0.49], [1, 0.51], [0, 0.51]]] },
  9: { lines: [[[-0.12, 1], [1, 1], [1, 0], [0, 0], [0, 0.5], [1, 0.5]]] },
};
/** Corner `at`, kept sharp on a line whose other corners are round: a second point stands right beside it, on the way to `next`. */
const sharp = ([x, y]: Pt, next: Pt): Pt[] => [[x, y], towards([x, y], next, 0.001)];
/** Hyundai's digits, after the N of its own logo: every line swings round at the upper right and the lower left, and turns sharply at the other corners. */
const WAVE: Digits = {
  0: { closed: true, lines: [[...sharp([0, 0], [1, 0]), [1, 0], ...sharp([1, 1], [0, 1]), [0, 1]]] },
  1: { narrow: 0.5, lines: [[[-0.35, 0], ...sharp([0.8, 0], [0.8, 1]), [0.8, 1.125]]] },
  2: { lines: [[[-0.1, 0], [1, 0], [1, 0.48], [0, 0.48], ...sharp([0, 1], [1, 1]), [1.12, 1]]] },
  3: { lines: [[[-0.1, 0], [1, 0], ...sharp([1, 0.48], [1, 1]), ...sharp([1, 1], [0, 1]), [-0.1, 1]], [[0.3, 0.48], [0.95, 0.48]]] },
  4: { lines: [[[0, -0.125], [0, 0.62], [1.2, 0.62]], [[0.78, 0.1], [0.78, 1.125]]] },
  5: { lines: [[[1.1, 0], ...sharp([0, 0], [0, 0.44]), ...sharp([0, 0.44], [1, 0.44]), [1, 0.44], [1, 1], [-0.1, 1]]] },
  6: { lines: [[[1.05, 0], ...sharp([0, 0], [0, 1]), [0, 1], ...sharp([1, 1], [1, 0.46]), [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.1, 0], [1, 0], [0.42, 1.09]]] },
  8: { closed: true, lines: [[...sharp([0, 0], [1, 0]), [1, 0], ...sharp([1, 1], [0, 1]), [0, 1]], [[0, 0.48], [1, 0.48], [1, 0.49], [0, 0.49]]] },
  9: { lines: [[[-0.05, 1], ...sharp([1, 1], [1, 0]), [1, 0], ...sharp([0, 0], [0, 0.54]), [0, 0.54], [1, 0.54]]] },
};
/** Lexus Racing's digits: one side of each bends in to a waist, as the frame of Lexus's grille does. */
const SPINDLE: Digits = {
  0: { closed: true, lines: [[[0, 0], [1, 0], [1, 1], [0, 1]]] },
  2: { lines: [[[-0.14, 0], [1, 0], [1, 0.3], [0, 0.72], [0, 1], [1.14, 1]]] },
  3: { lines: [[[-0.14, 0], [1, 0], [1, 0.27], [0.76, 0.48], [1, 0.69], [1, 1], [-0.14, 1]], [[0.2, 0.48], [0.76, 0.48]]] },
  5: { lines: [[[1.14, 0], [0, 0], [0, 0.42], [0.8, 0.42], [1, 0.6], [1, 1], [-0.14, 1]]] },
  7: { lines: [[[-0.14, 0], [1, 0], [1, 0.27], [0.42, 0.7], [0.42, 1.12]]] },
  9: { lines: [[[-0.1, 1], [1, 1], [1, 0], [0, 0], [0, 0.4], [0.2, 0.56], [1, 0.56]]] },
};
/** BMW Works Racing's digits: square and sharp, with one long slant in each, like the strokes of the M. */
const WORKS: Digits = {
  0: { closed: true, lines: [[[0.3, 0], [1, 0], [1, 0.76], [0.7, 1], [0, 1], [0, 0.24]]] },
  1: { narrow: 0.5, lines: [[[-0.35, 0.3], [0.7, -0.05], [0.7, 1.155]]] },
  2: { lines: [[[-0.1, 0], [1, 0], [1, 0.36], [0, 0.78], [0, 1], [1.12, 1]]] },
  3: { lines: [[[-0.1, 0], [1, 0], [1, 0.74], [0.7, 1], [-0.1, 1]], [[0.3, 0.48], [0.9, 0.48]]] },
  4: { lines: [[[0.5, -0.155], [0, 0.66], [1.14, 0.66]], [[0.8, 0.28], [0.8, 1.155]]] },
  5: { lines: [[[1.1, 0], [0, 0], [0, 0.43], [1, 0.43], [1, 0.74], [0.7, 1], [-0.1, 1]]] },
  6: { lines: [[[1.02, 0], [0.42, 0], [0, 0.34], [0, 1], [1, 1], [1, 0.47], [0.1, 0.47]]] },
  7: { lines: [[[-0.12, 0], [1, 0], [1, 0.14], [0.3, 1.13]]] },
  9: { lines: [[[-0.02, 1], [0.58, 1], [1, 0.66], [1, 0], [0, 0], [0, 0.53], [0.9, 0.53]]] },
};
/** Cadillac Racing's: sharp, and round digits end in a point at the foot, like the shield in the maker's crest. */
const CREST: Digits = {
  0: { closed: true, lines: [[[0, 0], [1, 0], [1, 0.84], [0.5, 1.04], [0, 0.84]]] },
  1: { narrow: 0.5, lines: [[[-0.35, 0.16], [0.7, -0.06], [0.7, 1.125]]] },
  2: { lines: [[[0, 0.3], [0, 0], [1, 0], [1, 0.4], [0, 0.76], [0, 1], [1.1, 1]]] },
  3: { lines: [[[-0.08, 0], [1, 0], [1, 0.84], [0.5, 1.04], [-0.05, 0.82]], [[0.32, 0.46], [0.9, 0.46]]] },
  4: { lines: [[[0.42, -0.125], [0, 0.6], [1.15, 0.6]], [[0.8, 0.2], [0.8, 1.125]]] },
  5: { lines: [[[1.08, 0], [0, 0], [0, 0.42], [1, 0.42], [1, 0.84], [0.5, 1.04], [-0.05, 0.82]]] },
  6: { lines: [[[1.05, 0], [0, 0], [0, 0.84], [0.5, 1.04], [1, 0.84], [1, 0.45], [0, 0.45]]] },
  7: { lines: [[[-0.08, 0], [1, 0], [1, 0.2], [0.4, 1.11]]] },
  8: { closed: true, lines: [[[0, 0], [1, 0], [1, 0.84], [0.5, 1.04], [0, 0.84]], [[0, 0.45], [1, 0.45], [1, 0.46], [0, 0.46]]] },
  9: { lines: [[[-0.05, 0.82], [0.5, 1.04], [1, 0.84], [1, 0], [0, 0], [0, 0.54], [1, 0.54]]] },
};
/** Copperline Racing's digits: round, but sharp where a letter of its name is, and ending flat. */
const COPPERLINE: Digits = {
  1: { narrow: 0.5, lines: [[[-0.35, 0], ...sharp([0.8, 0], [0.8, 1]), [0.8, 1.15]]] },
  2: { lines: [[[-0.12, 0], [1, 0], [1, 0.5], [0, 0.5], ...sharp([0, 1], [1, 1]), [1.12, 1]]] },
  3: { lines: [[[-0.12, 0], [1, 0], [1, 1], [-0.12, 1]], [[0.24, 0.5], [1, 0.5]]] },
  4: { lines: [[[0, -0.15], ...sharp([0, 0.62], [1, 0.62]), [1.2, 0.62]], [[0.8, 0.1], [0.8, 1.15]]] },
  5: { lines: [[[1.1, 0], ...sharp([0, 0], [0, 0.44]), ...sharp([0, 0.44], [1, 0.44]), [1, 0.44], [1, 1], [-0.12, 1]]] },
  6: { lines: [[[1.1, 0], [0, 0], [0, 1], [1, 1], [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.12, 0], ...sharp([1, 0], [0.42, 1.1]), [0.42, 1.12]]] },
  8: { closed: true, lines: [[[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0.49], [1, 0.49], [1, 0.5], [0, 0.5]]] },
  9: { lines: [[[-0.12, 1], [1, 1], [1, 0], [0, 0], [0, 0.54], [1, 0.54]]] },
};
/** Shadow Racing's digits: with whole half circles, and drawn so that the stripes in them run on without a break: no line ends inside another one. */
const STRIPES: Digits = {
  1: { narrow: 0.5, lines: [[[-0.3, 0], [0.85, 0], [0.85, 1.15]]] },
  2: { lines: [[[-0.1, 0], [1, 0], [1, 0.48], [0, 0.48], [0, 1], [1.12, 1]]] },
  3: { lines: [[[-0.1, 0], [1, 0], [1, 0.5], [0.3, 0.5]], [[0.3, 0.5], [1, 0.5], [1, 1], [-0.1, 1]]] },
  4: { lines: [[[0, -0.15], [0, 0.62], [1.2, 0.62]], [[0.78, 0.1], [0.78, 1.15]]] },
  5: { lines: [[[1.1, 0], ...sharp([0, 0], [0, 0.45]), ...sharp([0, 0.45], [1, 0.45]), [1, 0.45], [1, 1], [-0.1, 1]]] },
  6: { lines: [[[1.05, 0], [0, 0], [0, 1], [1, 1], [1, 0.46], [0, 0.46]]] },
  7: { lines: [[[-0.14, 0], [1, 0], [0.42, 1.12]]] },
  9: { lines: [[[-0.05, 1], [1, 1], [1, 0], [0, 0], [0, 0.54], [1, 0.54]]] },
};
/**
 * For each design: how far it leans, how round its corners are, and how thick and wide its digits are. All in shares of the height of
 * the middle line. A design can bring digits of its own, for those it draws differently.
 * Or all its digits are filled outlines (`filled`) in place of lines. `falls` says where its shadow lies: right and down are 1,
 * and `deep` how far it falls, if not the usual way. `striped` parts every line into three stripes, with the outline's colour between them.
 */
const SHAPES: Record<BigNumberStyle['design'], { lean: number; round: number; thick: number; wide: number; join: CanvasLineJoin; digits?: Digits; filled?: typeof SLAB; falls?: Pt; deep?: number; striped?: boolean }> = {
  slanted: { lean: 0.22, round: 0.06, thick: 0.24, wide: 0.59, join: 'bevel' },
  rounded: { lean: 0.1, round: 0.2, thick: 0.245, wide: 0.62, join: 'round' },
  block: { lean: 0, round: 0, thick: 0.265, wide: 0.64, join: 'bevel' },
  // Dodge Motorsports: heavy and square like Dodge's own lettering, leaning like the two bars on its cars.
  charger: { lean: 0.3, round: 0.14, thick: 0.29, wide: 0.66, join: 'bevel' },
  slab: { lean: 0.2, round: 0, thick: 0, wide: 0, join: 'round', filled: SLAB, falls: [-1, 1] },
  // Ford Performance Racing: wide and leaning forward with cut corners, like the GT on its GT1 cars.
  mustang: { lean: 0.27, round: 0, thick: 0.27, wide: 0.7, join: 'miter', digits: MUSTANG },
  // Hornet Sports.
  stinger: { lean: 0.26, round: 0, thick: 0.25, wide: 0.62, join: 'miter', digits: STINGER },
  // 23XI Racing, after the numbers on its real cars.
  flight: { lean: 0.27, round: 0, thick: 0.27, wide: 0.66, join: 'miter', digits: FLIGHT },
  // Mobil 1 Racing's: upright, with whole half circles, like the letters of the maker's name.
  round: { lean: 0, round: 0.5, thick: 0.27, wide: 0.6, join: 'miter', digits: ROUND_DIGITS },
  // Chaparral: the round digits with straight tails of its Konica Minolta cars, with their shadow above them.
  chaparral: { lean: 0, round: 0, thick: 0, wide: 0, join: 'miter', filled: CHAPARRAL_DIGITS, falls: [1, -1] },
  // Jägermeister Racing: broken letters, like the name on the bottle, leaning a little.
  fraktur: { lean: 0.12, round: 0, thick: 0, wide: 0, join: 'miter', filled: FRAKTUR_DIGITS },
  // Oakspeed: block letters with cut corners and slab feet, like the team's name.
  varsity: { lean: 0.1, round: 0, thick: 0, wide: 0, join: 'miter', filled: VARSITY },
  // Raven Shadows: leaves with a sharp tip and slits, like the feathers on its cars.
  raven: { lean: 0.2, round: 0, thick: 0, wide: 0, join: 'bevel', filled: RAVEN_DIGITS },
  // Escudería Grifo: fat broken digits with swinging ends, like the name on the bottle.
  grifo: { lean: 0.06, round: 0, thick: 0, wide: 0, join: 'round', filled: GRIFO_DIGITS },
  // Toyota Gazoo Racing: wide and low like the two letters of its GR, with their lean.
  gazoo: {
    lean: 0.255, round: 0.24, thick: 0.27, wide: 0.78, join: 'miter',
    // With hard corners on its left, or this round it reads as an S.
    digits: { 5: { lines: [[[1.06, 0], [-0.13, 0]], [[0.04, 0], [0.04, 0.42]], [[-0.13, 0.42], [1, 0.42], [1, 1], [0, 1], [0, 0.8]]] } },
  },
  // Mustang Cobra Jet: upright, wide and square with round corners, like the lettering of the team's logo.
  cobra: { lean: 0, round: 0.24, thick: 0.27, wide: 0.86, join: 'round' },
  // Mugen Power: very heavy, wide and leaning like Honda's HRC lettering, round outside, with narrow square slits inside.
  hrc: { lean: 0.24, round: 0.17, thick: 0.31, wide: 0.76, join: 'miter', digits: HRC },
  // Hyundai N Motorsport's: with the N's deep shadow.
  wave: { lean: 0.3, round: 0.36, thick: 0.27, wide: 0.6, join: 'miter', digits: WAVE, deep: 0.14 },
  // Lexus Racing's: wide like the maker's lettering.
  spindle: { lean: 0.24, round: 0, thick: 0.24, wide: 0.64, join: 'miter', digits: SPINDLE },
  // Nismo's, after the letters of its name.
  nismo: { lean: 0.14, round: 0, thick: 0, wide: 0, join: 'round', filled: NISMO },
  // Ironmile Racing: heavy and narrow with round corners, like the letters of the team's name.
  ironmile: { lean: 0.2, round: 0.2, thick: 0.285, wide: 0.6, join: 'bevel' },
  // BMW Works Racing.
  works: { lean: 0.28, round: 0, thick: 0.29, wide: 0.56, join: 'miter', digits: WORKS },
  // Cadillac Racing.
  crest: { lean: 0.16, round: 0, thick: 0.25, wide: 0.64, join: 'miter', digits: CREST },
  // Copperline Racing: round like the letters of the team's name, made for a thin line down the middle (`inline`).
  copperline: { lean: 0.27, round: 0.26, thick: 0.3, wide: 0.62, join: 'miter', digits: COPPERLINE },
  // Shadow Racing: every digit is made of the three stripes on its cars.
  stripes: { lean: 0, round: 0.34, thick: 0.3, wide: 0.66, join: 'miter', digits: STRIPES, striped: true },
};

/** Stands for the thin line down the middle in place of how far an outline goes beyond the digit. */
const INLINE = -1;

/** Adds a line with round corners to the path: a ring, or an open line that goes on for `beyond` at both ends. */
function trace(ctx: CanvasRenderingContext2D, pts: Pt[], ring: boolean, round: number, beyond: number): void {
  const n = pts.length;
  if (ring) ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  else ctx.moveTo(...towards(pts[0], pts[1], -beyond));
  for (let k = ring ? 0 : 1; k < (ring ? n : n - 1); k++) {
    const [before, corner, after] = [pts[(k + n - 1) % n], pts[k], pts[(k + 1) % n]];
    const [a, b] = [before, after].map((p) => Math.hypot(p[0] - corner[0], p[1] - corner[1]));
    const cos = ((before[0] - corner[0]) * (after[0] - corner[0]) + (before[1] - corner[1]) * (after[1] - corner[1])) / (a * b);
    // A sharp corner or a short line has no room for the whole radius.
    const radius = Math.min(round, 0.45 * Math.min(a, b) * Math.sqrt((1 - cos) / (1 + cos)));
    if (radius > 0.001) ctx.arcTo(...corner, ...after, radius);
    else ctx.lineTo(...corner);
  }
  if (ring) ctx.closePath();
  else ctx.lineTo(...towards(pts[n - 1], pts[n - 2], -beyond));
}

export function drawBigNumber(ctx: CanvasRenderingContext2D, number: string, { design, colour, last, outline, rim, inline, shadow }: BigNumberStyle): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const { lean, round, thick, wide, join, digits: own, filled, falls: [right, down] = [1, 1], deep = 0.07, striped } = SHAPES[design];
  const drawn = { ...DIGITS, ...own };
  const digits = [...number].filter((d) => d in drawn);
  if (!digits.length) return;
  const [edge, gap, second, fall] = [0.05, 0.075, rim ? 0.045 : 0, shadow ? deep : 0];
  const out = edge + second;
  const widths = digits.map((d) => filled ? filled.digits[d][0] / filled.height : wide * (drawn[d].narrow ?? 1));
  const across = widths.reduce((a, b) => a + b) + digits.length * thick + (digits.length - 1) * gap;
  // As big as fits, with its outline.
  const size = Math.min(h / (1 + thick + 2 * out + fall), w / (across + 2 * out + fall + lean * (1 + thick + 2 * out)));
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(size, size);
  ctx.lineJoin = join;
  // From the bottom up. An outline also goes round the ends of the lines.
  const end = digits.length > 1 && last ? digits.length - 1 : digits.length;
  const layers: [style: string | undefined, beyond: number, off: number, from?: number, to?: number][] = [[shadow, out, 0.5], [rim, out, -0.5], [outline, edge, -0.5], [colour, 0, -0.5, 0, end], [last, 0, -0.5, end]];
  // Narrower lines on top of the digit: the gaps, then the stripe in the middle.
  if (striped) layers.push([outline, -0.27 * thick, -0.5], [colour, -0.365 * thick, -0.5, 0, end], [last, -0.365 * thick, -0.5, end]);
  if (inline) layers.push([inline, INLINE, -0.5]);
  for (const [style, beyond, off, from, to] of layers) {
    if (!style) continue;
    ctx.save();
    ctx.transform(1, 0, -lean, 1, off * fall * right, off * fall * down);
    ctx.beginPath();
    let x = -across / 2 + thick / 2;
    digits.forEach((d, i) => {
      const { lines, closed = false } = drawn[d];
      const s = widths[i] / (d === '1' ? 1.1 : 1);
      if (i >= (from ?? 0) && i < (to ?? digits.length)) {
        if (filled) traceOutline(ctx, filled.digits[d][1], (u, v) => [x + u / filled.height, v / filled.height + 0.5]);
        else for (const line of lines) trace(ctx, line.map(([u, v]): Pt => [x + u * s, v - 0.5]), closed, round, Math.max(0, beyond));
      }
      x += widths[i] + thick + gap;
    });
    ctx.strokeStyle = style;
    ctx.lineWidth = beyond === INLINE ? 0.06 : thick + 2 * beyond;
    if (thick + beyond) ctx.stroke();
    if (filled) {
      ctx.fillStyle = style;
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** The part of the car's paint that lies under the numbers, a little above it, with the number's picture spread over it. */
function overPaint({ root, spec }: CarTemplate, spots: PlateSpot[]): THREE.BufferGeometry {
  const [position, normal, uv]: number[][] = [[], [], []];
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  for (const { center, normal: towards, up, width } of spots) {
    const n = new THREE.Vector3(...towards).normalize();
    const right = new THREE.Vector3(...up).cross(n).normalize();
    // From the car to the number's picture, 0 to 1 across and up, and metres above it.
    const flat = new THREE.Matrix4().makeBasis(right.multiplyScalar(width), n.clone().cross(right).setLength(width / PLATE_ASPECT), n).setPosition(...center).invert();
    root.getObjectByName('Body')!.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material.name in spec.livery)) return;
      const geometry: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const place = inverse.clone().multiply(o.matrixWorld);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k).applyMatrix4(place));
        const facing = new THREE.Triangle(corners[0], corners[1], corners[2]).getNormal(new THREE.Vector3());
        if (facing.dot(n) < 0.6) continue;
        let shape = corners.map((c) => ({ c, q: c.clone().applyMatrix4(flat) }));
        if (shape.some(({ q }) => Math.abs(q.z) > 0.2)) continue;
        for (const [axis, side] of [['x', 1], ['x', -1], ['y', 1], ['y', -1]] as const) {
          const inside = ({ q }: (typeof shape)[number]) => 0.5 - side * q[axis];
          shape = shape.flatMap((a, k) => {
            const b = shape[(k + 1) % shape.length];
            const [da, db] = [inside(a), inside(b)];
            const cross = da * db < 0 ? [{ c: a.c.clone().lerp(b.c, da / (da - db)), q: a.q.clone().lerp(b.q, da / (da - db)) }] : [];
            return [...(da >= 0 ? [a] : []), ...cross];
          });
        }
        for (let k = 2; k < shape.length; k++)
          for (const { c, q } of [shape[0], shape[k - 1], shape[k]]) {
            position.push(...c.clone().addScaledVector(facing, 0.003).toArray());
            normal.push(...facing.toArray());
            uv.push(q.x + 0.5, q.y + 0.5);
          }
      }
    });
  }
  const made = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) made.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  return made;
}
/** One shape for all cars of a model. */
const shapes = new WeakMap<CarTemplate, THREE.BufferGeometry>();
export function numberShape(template: CarTemplate, spots: PlateSpot[]): THREE.BufferGeometry {
  let shape = shapes.get(template);
  if (!shape) shapes.set(template, (shape = overPaint(template, spots)));
  return shape;
}

export function numberMaterial(number: string, style: BigNumberStyle): THREE.MeshStandardMaterial & { map: THREE.CanvasTexture } {
  const canvas = Object.assign(document.createElement('canvas'), { width: 768, height: 512 });
  drawBigNumber(canvas.getContext('2d')!, number, style);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return Object.assign(new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { map });
}

const worn = new WeakMap<RaceCar, (number: string, style: BigNumberStyle) => void>();
/** Gives a car big numbers in place of the engine's plates. Its own `setNumber` then changes them, in the style they have. */
export function giveBigNumbers(car: RaceCar, template: CarTemplate, spots: PlateSpot[]): void {
  const material = numberMaterial('', PLAIN_NUMBER);
  car.object.add(new THREE.Mesh(numberShape(template, spots), material));
  let now = PLAIN_NUMBER;
  const wear = (number: string, style: BigNumberStyle) => {
    now = style;
    drawBigNumber((material.map.image as HTMLCanvasElement).getContext('2d')!, number, style);
    material.map.needsUpdate = true;
  };
  worn.set(car, wear);
  car.setNumber = (number) => wear(String(number), now);
  const dispose = car.dispose.bind(car);
  car.dispose = () => {
    material.map.dispose();
    material.dispose();
    dispose();
  };
}
export function setBigNumber(car: RaceCar, number: string, style: BigNumberStyle): void {
  worn.get(car)?.(number, style);
}
