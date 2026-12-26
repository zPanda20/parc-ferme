/**
 * Racing side by side. Nothing here decides that there will be a battle, or who wins one: it is only
 * how a driver behaves with another car beside them. They keep to their own part of the road, right
 * through the bend, and whoever is quicker there comes out ahead. The numbers are in config/battles.ts.
 */
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import type { DamageState } from './damage';
import { limpingAhead } from './limping';
import type { Overtaking } from './overtaking';
import type { PitLane } from './pits';
import { tuningOf, type Tuning } from './tuning';

/** One car's part of this in `car.ext`. */
export interface Battling {
  /** Cars side by side with it, to its left and its right. */
  left: number;
  right: number;
  /** How far the furthest ahead of them is ahead of it (m). */
  behind: number;
  /** The car that is furthest ahead of them, or -1. */
  foe: number;
  /** For the bend it is in or coming to: its lap and place, and how well the driver takes it. */
  bend: string;
  nerve: number;
  /** Who it wants its place back from, and until when (race time). */
  rival: number;
  answerUntil: number;
}

type BattlingCar = Car<DamageState & { battle: Battling; overtaking: Overtaking }>;
type BattlingRace = Race<DamageState & { battle: Battling; overtaking: Overtaking }, { pits: PitLane | null }>;

/** Room to the edge of the road from the middle of a car (m), as in the engine. */
const EDGE = 1.1;
/** Side by side is at least this far apart across the road (m): otherwise one is behind the other. */
const ACROSS = 1.4;
/** What the engine adds to `ffW` in a tick. */
const STEP = 2.5 / 60;
/** A bend sharper than this (1/m) counts. */
const BEND = 1 / 250;

export const newBattling = (): Battling => ({ left: 0, right: 0, behind: 0, foe: -1, bend: '', nerve: 0, rival: -1, answerUntil: 0 });

/**
 * What a driver's character changes. An average driver has 75 for attack (late braking) and composure,
 * and 60 for aggression, and drives by the numbers in config/battles.ts as they stand.
 */
function characterOf(car: BattlingCar, B: Tuning['battles']): { room: number; nerve: number; beaten: number; answerFor: number } {
  const { attack = 75, composure = 75 } = car.entry.driver.ratings as { attack?: number; composure?: number };
  return {
    room: B.room + (car.style === 'clean' ? B.cleanRoom : 0),
    // Calm drivers take every bend alike.
    nerve: B.nerve * Math.max(0.2, 1 + (75 - composure) / 50),
    // Late brakers still have a go from further back.
    beaten: B.beaten + (attack - 75) / 25,
    answerFor: B.answerFor * Math.max(0, 1 + (car.aggr - 60) / 60),
  };
}

/** In charge of itself, and racing. */
const fighting = (car: BattlingCar) =>
  car.path === 'main' && car.state === 'drive' && !car.finished && car.ext.limp === 1 && car.off <= 0 && car.phaseT <= 0 && car.mistakeTimer <= 0;

/** Before every tick: who is beside whom. */
export function findBattles(race: BattlingRace): void {
  const lap = race.lapLength;
  const manners = tuningOf(race).battles;
  const on = race.cars.filter((car) => car.path === 'main' && car.state === 'drive' && !car.finished && car.phaseT <= 0);
  const foes = race.cars.map((car) => car.ext.battle.foe);
  for (const car of race.cars) Object.assign(car.ext.battle, { left: 0, right: 0, behind: 0, foe: -1 });
  for (const car of on) {
    const own = car.ext.battle;
    for (const other of on) {
      if (other === car) continue;
      let along = other.s - car.s;
      if (Math.abs(along) > lap / 2) along -= Math.sign(along) * lap;
      const across = other.d - car.d;
      if (Math.abs(along) > manners.alongside || Math.abs(across) < ACROSS) continue;
      if (across > 0) own.right++;
      else own.left++;
      if (along > own.behind) {
        own.behind = along;
        own.foe = other.idx;
      }
    }
    // It was beside a car that has got away: now it wants the place back.
    const foe = foes[car.idx]!;
    if (foe >= 0 && own.left + own.right === 0 && race.cars[foe]!.progress > car.progress) {
      own.rival = foe;
      own.answerUntil = race.t + characterOf(car, manners).answerFor;
    }
  }
}

/**
 * As near to `d` as the cars alongside allow. The engine sees to that itself, but it then also stops
 * the car from moving across the road with its line, and the others move on. So: a hair less than it allows.
 */
function besides(race: BattlingRace, car: BattlingCar, d: number): number {
  const { length, width } = race.rules.vehicle;
  const margin = width + (car.style === 'elbows' ? -0.15 : car.style === 'clean' ? 0.6 : 0.3) + 0.001;
  let [lo, hi] = [-Infinity, Infinity];
  for (const other of race.cars) {
    if (other === car || !race.racing(other) || race.apart(car, other)) continue;
    const [x, z] = [other.x - car.x, other.z - car.z];
    const along = x * car.tx + z * car.tz;
    const across = z * car.tx - x * car.tz;
    if (Math.abs(along) >= length + 1.2 || Math.abs(across) < width - 0.2 || Math.abs(across) >= 5) continue;
    if (across > 0) hi = Math.min(hi, car.d + across - margin);
    else lo = Math.max(lo, car.d + across + margin);
  }
  return lo <= hi ? Math.max(lo, Math.min(hi, d)) : (lo + hi) / 2;
}

/** In `drive`: keep to a part of the road that leaves the others theirs. */
export function battle(race: BattlingRace, car: BattlingCar, target: DriveTarget): void {
  const own = car.ext.battle;
  if (!fighting(car) || car.ext.overtaking.dive) return;
  if (own.left + own.right === 0) return answer(race, car);
  const manners = tuningOf(race).battles;
  const { room, nerve, beaten } = characterOf(car, manners);
  const line = race.line(car);
  const path = race.pathOf(car);
  const half = path.halfAt(car.s) - EDGE;
  // Share the road out: everyone takes the line they would, in the part that is left to them.
  const lo = Math.min(half, -half + own.left * room);
  const hi = Math.max(-half, half - own.right * room);
  const share = Math.max(0, hi - lo) / (2 * half);
  if (target.follow) {
    target.d = (lo + hi) / 2 + target.d * share;
    // A smaller part of the road is a smaller way across it, too: the engine adds a little to this every tick.
    car.ffW = Math.max(0, share - STEP);
  } else target.d = Math.max(lo, Math.min(hi, target.d));
  target.d = besides(race, car, target.d);
  // The move is made: from here on they race side by side.
  car.passSide = 0;
  car.passTarget = -1;
  car.defendTimer = 0;

  const k = path.ks[car.i]!;
  const corner = line.corners.find(({ exit }) => exit > car.s) ?? line.corners[0];
  const bend = `${corner?.exit ?? 0 > car.s ? car.lap : car.lap + 1}/${corner?.apex}`;
  if (own.bend !== bend) {
    own.bend = bend;
    own.nerve = (race.rng() + race.rng() - 1) * nerve;
  }
  // Too far back to have a claim to the bend: tuck in, and try again after it.
  if (own.behind > beaten && line.vCap[path.indexAt(car.s + car.v * 0.5)]! < car.v * 0.97) target.v *= 1 - manners.lift;
  if (Math.abs(k) < BEND) return;
  // Half the road's difference each: the inside car goes slower, the outside one can go faster.
  const inside = Math.sign(k) * (own.left - own.right);
  target.v *= 1 + own.nerve - (manners.tighter * Math.abs(k) * inside * room) / 2;
}

/** Just beaten by the car ahead: out of the bend, pull out to the side they leave open. */
function answer(race: BattlingRace, car: BattlingCar): void {
  const own = car.ext.battle;
  if (race.t > own.answerUntil || car.passSide !== 0) return;
  const rival = race.cars[own.rival]!;
  const along = (rival.x - car.x) * car.tx + (rival.z - car.z) * car.tz;
  if (!race.racing(rival) || along <= 0 || along > tuningOf(race).battles.answerFrom || rival.path !== car.path) return;
  if (Math.abs(race.pathOf(car).ks[car.i]!) > BEND || limpingAhead(race, car)) return;
  car.passSide = rival.d > 0 ? -1 : 1;
  car.passTarget = rival.idx;
  car.passTimer = 5;
}
