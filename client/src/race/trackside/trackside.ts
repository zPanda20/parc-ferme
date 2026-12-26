/**
 * Everything around a circuit that RallyX Manager had too: stands with a crowd, the start lights, a
 * footbridge, screens, tyre walls, the paddock, flags, woods and a few landmarks. looks.ts says which
 * circuit gets what. It all stands behind the barriers, so no car ever gets to it.
 */
import { barriersOf, type Side, type Track, type TrackPath } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { inChicane, runoff } from '../../../../rules/openwheel/runoff';
import { createRng } from '../../../../shared/rng';
import * as around from './around';
import { camp, hillSign, kangaroo, PITCH, windmill } from './bathurst';
import { buildHouses, buildFlat, buildStreets, keepClear, keepRiverClear, paving, treesOf } from './country';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from './build';
import { lookOf, type Extra, stretchAt } from './looks';
import { bridgeTent, CORNER_STAND, PODIUM, podium, VIP_HALL, vipHall } from './bernRace';
import { LEAN, oldPits } from './oldPits';
import { OWN_PITS } from './ownPits';
import type { Room } from './room';
import { SAMBADROME } from './sambadrome';
import { ELIPSE, elipse } from './santiagoPark';
import { buildSpeedway } from './speedway';
import { ovalAround } from './roval';
import { SPEEDWAYS } from './speedways';
import * as stands from './stands';
import { buildStreet, type Watched } from './street';
import { drawTrees, plantTrees } from './trees';
import { buildGravel, buildRoads, buildRoof, woodlandTrees } from './woodland';

/** Pieces that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** A barrier further from the middle of the road than this is out of reach for the start lights (m). */
const LONGEST_BEAM = 45;
/** On a `light` speedway trees have fewer faces from here on, and fewer still from here on (m from the road). */
const FAR_TREES = [60, 150] as const;
/** The garages of pitLane.ts, from the middle of the lane: how far their backs are, and their middle. */
const GARAGES = { back: 17, middle: 9 };
/** Corners tighter than this have tyres in front of the outside barrier (m). */
const TYRE_RADIUS = 110;
/** Tyres stand on ground no further above or below that in front of the barrier than this (m). */
const TYRE_STEP = 1.5;
/** How far past the corner the tyres go on: that is where cars slide to (m). */
const TYRES_AFTER = 24;
const TYRE_LENGTH = 6;

export interface Trackside {
  meshes: THREE.Mesh[];
  /** What cameras can't see through. */
  solids: Solid[];
}

interface TurnData {
  turns?: { s: number }[];
  pitBoxes?: { from: number; spacing: number; side: number; count: number };
}

/** The colour of the tyre wall that stands in place of the plain barrier at `s`, or null if there is none. */
export type TyreWalls = (s: number, side: Side) => string | null;

/** @param piece the plain barrier is drawn in pieces about this long (m) */
export function tyreWalls(track: Track, room: Room, piece: number): TyreWalls {
  const { main } = track.paths;
  const look = lookOf(track.def.id);
  const { kerbs, tyres: paints = kerbs } = look;
  const barriers = barriersOf(track, runoff.width);
  const count = Math.round(main.length / piece);
  const long = main.length / count;
  // An oval's outside wall is bare concrete.
  const oval = track.def.data?.oval as { runs: [number, number][] } | undefined;
  const onOval = (s: number) =>
    oval?.runs.some(([from, to]) => (from < to ? s >= from && s <= to : s >= from || s <= to)) ?? false;
  const walls = ([-1, 1] as const).map((side) => {
    const limits = side > 0 ? barriers.right : barriers.left;
    /** Room for two rows. */
    const deep = (s: number) => {
      const at = main.wrap(s);
      return room.free(...main.pointAt(at, side * (limits[main.indexAt(at)]! + 1.3)), 0.2);
    };
    return Array.from({ length: count }, (_, i) => {
      const s = i * long;
      if (onOval(s) || inChicane(track, s) || !deep(s) || !deep(s + long / 2) || !deep(s + long)) return false;
      for (let d = 0; d <= TYRES_AFTER; d += long)
        if (main.ks[main.indexAt(main.wrap(s - d))]! * -side > 1 / TYRE_RADIUS) return true;
      return false;
    });
  });
  return (s, side) => {
    const at = main.wrap(s);
    const tyres = walls[side > 0 ? 1 : 0]![Math.min(count - 1, Math.floor(at / long + 1e-6))];
    return tyres ? (stretchAt(look, at)?.colours ?? paints)[Math.floor(at / TYRE_LENGTH) % 2]! : null;
  };
}

/** @param heightAt the ground, if that isn't the track's own */
export function buildTrackside(
  track: Track,
  room: Room,
  tyres: TyreWalls,
  heightAt: (x: number, z: number) => number = (x, z) => track.heightAt(x, z),
): Trackside {
  const look = lookOf(track.def.id);
  const { main } = track.paths;
  const lane = track.paths.pit as TrackPath | undefined;
  const { turns = [], pitBoxes: boxes } = (track.def.data ?? {}) as TurnData;
  const barriers = barriersOf(track, runoff.width);
  /** What shines by itself in the evening: fires and lamps. */
  const lit = new FlatBuilder();
  const rng = createRng(4100);
  /** Where the TV cameras beside the track stand, if people keep away from them. */
  const filmed = (look.clearCameras ? (track.def.cameras ?? []) : []).map(({ path, s, lateral }) => track.paths[path]!.pointAt(s, lateral));
  /** Where people sit or stand along the walls. */
  const watched: Watched[] = [];

  const blocks = new Map<string, { faces: FlatBuilder; people: V3[] }>();
  const blockAt = (x: number, z: number) => {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let block = blocks.get(key);
    if (!block) blocks.set(key, (block = { faces: new FlatBuilder(), people: [] }));
    return block;
  };
  const siteOf = (frame: Frame) => {
    const { faces, people } = blockAt(frame.x, frame.z);
    return { site: new Site(frame, faces, heightAt), people };
  };
  /** Which side of the lap the pit lane is on. */
  const pitSide = lane && boxes ? (Math.sign(main.project(...lane.pointAt(boxes.from)).lateral) as Side) : 1;

  const own = OWN_PITS[track.def.id];
  // The woods and roads of the map keep clear of the track only: they are where they are.
  const land = look.woodland ? [...buildGravel(track.def.id, room, heightAt), ...buildRoads(track.def.id, room, heightAt), ...buildRoof(track, room, heightAt, look.palette)] : [];
  if (own) for (const { frame, long, deep } of [...own.taken, ...(own.stand ? [own.stand] : []), ...(own.stands ?? []).map(({ rows, ...stand }) => ({ ...stand, deep: stands.bleacherDepth(rows) }))]) room.takeRect(frame, long, deep);
  else if (lane && boxes && look.garages !== false) {
    const side = Math.sign(boxes.side);
    for (let i = 0; i < boxes.count; i++) {
      const s = boxes.from + i * boxes.spacing;
      const r = boxes.spacing / 2 + 1;
      const [x, z] = lane.pointAt(s, side * (lane.halfAt(s) + GARAGES.middle));
      room.take(x, z, Math.max(r, GARAGES.back - GARAGES.middle + 1));
    }
  }

  // What has one right place comes first, then what fits in around it.
  for (const extra of look.extras ?? []) if (typeof extra.at === 'number') landmark(extra, extra.at);
  startLights();
  const plan = SPEEDWAYS[track.def.id];
  /** The whole oval, where the lap uses only part of it. */
  const oval = plan ? ovalAround(track) : null;
  const speedway = plan ? buildSpeedway(oval?.track ?? track, plan, room, oval?.barriers ?? barriers, heightAt) : null;
  // The fence stands all along the outside wall.
  if (speedway && !oval) watched.push({ from: 0, to: main.length, side: 1 });
  for (const s of [look.bridge ?? []].flat()) bridge(s);
  if (own) {
    if (own.stand) {
      const { site, people } = siteOf(own.stand.frame);
      own.stand.build(site, people, rng);
    }
    for (const { frame, long, rows, seats } of own.stands ?? []) {
      const { site, people } = siteOf(frame);
      stands.bleachers(site, long, rows, people, rng, seats);
      // The part of the lap it looks at: the nearest wall in front of its middle.
      const { s, lateral } = main.project(...site.at(long / 2, 0));
      watch(s, long, lateral > 0 ? 1 : -1);
    }
    for (const { frame, long } of own.trucks) if (fitted(frame, long, 14)) around.trucks(siteOf(frame).site, long, TRUCKS, rng);
    for (const { frame, long } of own.tents) if (fitted(frame, long, 13)) around.tents(siteOf(frame).site, long, 13);
    for (const { frame, long } of own.cars ?? []) if (fitted(frame, long, 5)) around.parked(siteOf(frame).site, long, rng);
    for (const { line, rows } of own.terraces ?? []) terrace(line, rows);
    for (const line of own.crowds ?? []) standing(line);
  } else if (lane && boxes && !look.plain) paddock(lane, boxes);
  const stretches = (look.extras ?? []).filter((extra) => typeof extra.at !== 'number');
  /** Stands with a place of their own go before those at the corners. */
  const seated = stretches.filter(({ what }) => what === 'grandstand' || what === 'covered-stand' || what === 'bleachers');
  for (const extra of seated) alongside(extra, extra.at as [number, number]);
  if (!look.plain && !look.woodland && !speedway) seats();
  for (const extra of stretches) if (!seated.includes(extra)) alongside(extra, extra.at as [number, number]);

  /** Takes the place, if it is free. */
  function fitted(frame: Frame, length: number, depth: number): boolean {
    if (!room.fits(frame, length, depth)) return false;
    room.takeRect(frame, length, depth);
    return true;
  }

  function landmark({ what, side: name, gap, size }: Extra, s: number): void {
    const side: Side = name === 'right' ? 1 : -1;
    if (what === 'sambadrome') {
      for (const { frame, long, deep, build } of SAMBADROME) {
        // The way out of the pits cuts off the end of one.
        let cut = 0;
        const from = (u: number): Frame => ({ ...frame, x: frame.x + frame.dirX * u, z: frame.z + frame.dirZ * u });
        while (cut < long && !room.fits(from(cut), long - cut, deep, 0)) cut += 3;
        if (long - cut < 20) continue;
        const { site, people } = siteOf(from(cut));
        room.takeRect(site.frame, long - cut, deep);
        build(site, long - cut, people, rng);
        const along = main.project(...site.at((long - cut) / 2, 0));
        watch(along.s, long - cut, along.lateral > 0 ? 1 : -1);
      }
      return;
    }
    if (what === 'vip-hall') {
      const { frame, long, deep } = VIP_HALL;
      room.takeRect(frame, long, deep, 1);
      const { site, people } = siteOf(frame);
      vipHall(site, people, rng);
      room.takeRect(PODIUM.frame, PODIUM.long, PODIUM.deep);
      podium(siteOf(PODIUM.frame).site);
      room.takeRect(CORNER_STAND.frame, CORNER_STAND.long, stands.bleacherDepth(CORNER_STAND.rows));
      const corner = siteOf(CORNER_STAND.frame);
      stands.bleachers(corner.site, CORNER_STAND.long, CORNER_STAND.rows, corner.people, rng, look.colours[0]!);
      bridgeTent((at) => siteOf(at).site);
      return watch(s, size, side);
    }
    if (what === 'elipse') {
      const { site, people } = siteOf(ELIPSE.frame);
      elipse(site, people, rng);
      room.takeRect(ELIPSE.frame, ELIPSE.long, ELIPSE.deep);
      return watch(s, ELIPSE.long, side);
    }
    const depth = { 'old-pits': 10 + LEAN, 'ferris-wheel': 22, church: 9, 'hill-sign': 8, windmill: 5 }[what as string] ?? size * 0.7;
    // The old pits step down a bend in short lengths; everything else is one building.
    const parts = what === 'old-pits' ? Math.round(size / 51) : 1;
    for (let i = 0; i < parts; i++) {
      const length = what === 'windmill' ? 10 : size / parts;
      const frame = room.beside(s + (i + 0.5 - parts / 2) * length, side, length - 1, depth, gap, 40);
      if (!frame) continue;
      const { site, people } = siteOf(frame);
      if (what === 'old-pits') {
        oldPits(back(site, LEAN), length - 1, 10, people, rng);
        // No trees where two lengths meet.
        for (const end of [0, length - 1]) room.take(...site.at(end, depth / 2), 14);
      } else if (what === 'timbered-house') around.timberedHouse(site, size, depth);
      else if (what === 'farmhouse') around.farmhouse(site, size, depth);
      else if (what === 'church') around.church(site, size, depth);
      else if (what === 'hill-sign') {
        hillSign(site, length - 1, lit);
        // Nothing grows in front of it.
        for (let u = 0; u < length; u += 15) for (const v of [-32, -14]) room.take(...site.at(u, v), 12);
      }
      else if (what === 'windmill') windmill(site, size);
      // The wheel is as deep as its legs are wide, about its middle.
      else if (what === 'ferris-wheel') around.ferrisWheel(back(site, 11), size);
    }
  }

  function alongside({ what, side: name, gap, size }: Extra, [from, to]: [number, number]): void {
    const side: Side = name === 'right' ? 1 : -1;
    if (what === 'grandstand' || what === 'covered-stand' || what === 'bleachers' || what === 'tents' || what === 'flags') {
      for (let s = from + size / 2, k = 0; s + size / 2 <= to + 1; s += size + 3, k++) row(what, s, side, size, gap, k);
      return;
    }
    if (what === 'crowd') {
      watched.push({ from: main.wrap(from), to: main.wrap(from) + to - from, side });
      crowd(from, to, side, gap, size);
      return;
    }
    const step = what === 'floodlights' ? 160 : what === 'cows' ? 22 : size;
    for (let s = from, k = 0; s < to; s += step, k++) {
      if (what === 'camps') {
        const frame = room.beside(s, side, PITCH, PITCH, gap, 6);
        if (!frame) continue;
        const { site, people } = siteOf(frame);
        camp(site, Math.round(s) * 7 + gap, people, lit);
        continue;
      }
      const more = what === 'cows' || what === 'kangaroos' ? hash2(k, 1) * 45 : what === 'palms' ? hash2(k, 2) * 14 : 0;
      const along = s + (what === 'floodlights' ? 0 : (hash2(k, 3) - 0.5) * step * 0.7);
      const frame = room.beside(along, side, 3, 3, gap + more);
      if (!frame) continue;
      const { site } = siteOf(frame);
      const [x, z] = site.at(1.5, 1.5);
      if (what === 'floodlights') around.floodlight(back(site, 1.5, 1.5), size);
      else if (what === 'cows') around.cow(site.faces, heightAt, x, z, k);
      else if (what === 'kangaroos') kangaroo(site.faces, heightAt, x, z, k);
      else around.palm(site.faces, heightAt, x, z, k);
    }
  }

  /** One of several alike beside each other, its middle at `s`. */
  function row(what: 'grandstand' | 'covered-stand' | 'bleachers' | 'tents' | 'flags', s: number, side: Side, size: number, gap: number, k: number): void {
    const rows = { grandstand: 13, 'covered-stand': 10, bleachers: 9, tents: 0, flags: 0 }[what];
    const depth = { grandstand: stands.standDepth(rows), 'covered-stand': stands.bleacherDepth(rows), bleachers: stands.bleacherDepth(rows), tents: 13, flags: 1 }[what];
    const frame = room.beside(s, side, size, depth, gap, 8);
    if (!frame) return;
    const { site, people } = siteOf(frame);
    if (what === 'tents') return around.tents(site, size, depth);
    if (what === 'flags') return around.flags(site, size, look.colours);
    if (what === 'grandstand') stands.grandstand(site, size, rows, people, rng, look.colours);
    else if (what === 'covered-stand') stands.coveredStand(site, size, rows, people, rng, look.colours[0]!);
    else stands.bleachers(site, size, rows, people, rng, look.colours[k % look.colours.length]!);
    watch(s, size, side);
  }

  function watch(s: number, length: number, side: Side): void {
    watched.push({ from: main.wrap(s - length / 2 - 4), to: main.wrap(s - length / 2 - 4) + length + 8, side });
  }

  /** From barrier to barrier at `s`, the left one first. `out` is how far behind their front it stands on each side. */
  function across(s: number, out: { left: number; right: number }): { site: Site; length: number; road: number } {
    const at = main.wrap(s);
    const i = main.indexAt(at);
    const [left, right] = [barriers.left[i]! + out.left, barriers.right[i]! + out.right];
    const { tx, tz } = main.sample(at);
    const [x, z] = main.pointAt(at, -left);
    let road = -Infinity;
    for (let lateral = -left; lateral <= right; lateral += 1) {
      // Over a bank beside the road, a little less room will do.
      const bank = Math.abs(lateral) > main.halfAt(at) ? 1.2 : 0;
      road = Math.max(road, track.heightAt(...main.pointAt(at, lateral)) - bank);
    }
    return { site: siteOf({ x, z, dirX: -tz, dirZ: tx }).site, length: left + right, road };
  }

  function startLights(): void {
    // Its posts are part of the barriers: beside the pit lane there is no room behind them.
    // They stand just ahead of the front row, which isn't always at the finish line.
    const s = main.length + 4.5 - track.def.grid.frontRowGap;
    const { site, length, road } = across(s, { left: 0.2, right: 0.2 });
    // With a wide lawn inside the road, they hang from the wall outside it.
    const left = barriers.left[main.indexAt(main.wrap(s))]!;
    stands.startGantry(site, length, road, left > LONGEST_BEAM ? left - main.halfAt(main.wrap(s)) : 0);
  }

  /** At `s`, or as near to it as there is room for the stairs on both sides. */
  function bridge(s: number): void {
    const out = { left: 2.4, right: 2.4 };
    for (let off = 0; off <= 200; off += 10)
      for (const way of off ? [1, -1] : [1]) {
        const { site, length, road } = across(s + way * off, out);
        const stairs = stands.STAIRS;
        const end = (u: number): Frame => {
          const [x, z] = site.at(u, -1.8);
          return { ...site.frame, x, z };
        };
        const [near, far] = [end(-stairs), end(length - 0.8)];
        if (!room.fits(near, stairs + 0.8, 3.6, 0) || !room.fits(far, stairs + 0.8, 3.6, 0)) continue;
        room.takeRect(near, stairs, 3.6);
        room.takeRect(far, stairs, 3.6);
        return stands.footbridge(site, length, road, look.colours[0]!);
      }
  }

  function paddock(pit: TrackPath, { from, spacing, side, count }: NonNullable<TurnData['pitBoxes']>): void {
    const way = Math.sign(side);
    const LENGTH = 40;
    const end = from + (count - 1) * spacing;
    for (let s = from, k = 0; s + LENGTH / 2 < end; s += LENGTH + 3, k++) {
      const { tx, tz } = pit.sample(s + LENGTH / 2);
      for (const [depth, out] of [
        [14, GARAGES.back + 3],
        [13, GARAGES.back + 20],
      ] as const) {
        const [x, z] = pit.pointAt(s + LENGTH / 2, way * (pit.halfAt(s) + out));
        const [dirX, dirZ] = [tx * way, tz * way];
        const frame = { x: x - (dirX * LENGTH) / 2, z: z - (dirZ * LENGTH) / 2, dirX, dirZ };
        if (!room.fits(frame, LENGTH, depth)) continue;
        room.takeRect(frame, LENGTH, depth);
        const { site } = siteOf(frame);
        if (out === GARAGES.back + 3) around.trucks(site, LENGTH, TRUCKS, rng);
        else around.tents(site, LENGTH, depth);
      }
    }
  }

  function seats(): void {
    // Opposite the pits, along the start straight.
    for (const s of look.country || own?.stands ? [] : [-170, -105, -40, 25, 90]) {
      const rows = 15;
      const frame = room.beside(s, -pitSide as Side, 60, stands.standDepth(rows), 3, 6);
      if (!frame) continue;
      const { site, people } = siteOf(frame);
      stands.grandstand(site, 60, rows, people, rng, look.colours);
      watch(s, 60, -pitSide as Side);
    }
    // Then on the outside of the corners, the tightest first.
    const corners = turns
      .map(({ s }) => ({ s, k: tightest(main, s) }))
      .sort((a, b) => Math.abs(b.k) - Math.abs(a.k));
    const [all, big] = look.stands;
    let built = 0;
    for (const { s, k } of corners) {
      const outside: Side = k > 0 ? -1 : 1;
      // Screens stand on the inside, where the crowd can see them.
      if (built < all) {
        const roofed = built < big;
        const rows = roofed ? 13 : 9;
        const depth = roofed ? stands.standDepth(rows) : stands.bleacherDepth(rows);
        const length = roofed ? 48 : 36;
        const frame =
          room.beside(s + 10, outside, length, depth, 3) ?? room.beside(s + 45, outside, length, depth, 3);
        if (frame) {
          const { site, people } = siteOf(frame);
          if (roofed) stands.grandstand(site, length, rows, people, rng, look.colours);
          else stands.bleachers(site, length, rows, people, rng, look.colours[built % look.colours.length]!);
          watch(s + 28, length + 35, outside);
          const across = built % 2 === 0 ? room.beside(s, -outside as Side, 11, 2, 3, 20) : null;
          if (across) stands.screen(siteOf(across).site, 11, 2);
          built++;
        }
      }
      // Where people can stand on the grass, and flags on the way out.
      const people = crowd(s - 25, s + 40, outside);
      // With fences of its own, a circuit has no others where nobody is.
      if (people > 0 || !look.fences) watch(s + 8, 65, outside);
      const row = built % 2 ? room.beside(s - 45, outside, 28, 1, 1.5) : null;
      if (row) around.flags(siteOf(row).site, 28, look.colours);
    }
  }

  /** People standing behind the barrier, packed at the front and thinning out behind. On a deep bank they sit in groups. Returns how many there are. */
  function crowd(from: number, to: number, side: Side, gap = 2.4, deep = 7): number {
    let count = 0;
    const at = side > 0 ? barriers.right : barriers.left;
    const bank = deep > 10;
    for (let s = from; s < to; s += bank ? 1.6 : 1.1)
      for (let d = 0; d < deep; d += bank ? 1.8 : 1) {
        if (rng() < 0.45 + 0.5 * (d / deep)) continue;
        if (bank && hash2(Math.floor(s / 6), Math.floor(d / 5)) < 0.45) continue;
        const along = main.wrap(s + (rng() - 0.5) * 0.6);
        const [x, z] = main.pointAt(along, side * (at[main.indexAt(along)]! + gap + d + (rng() - 0.5) * 0.5));
        if (!room.free(x, z, 1) || filmed.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < look.clearCameras!)) continue;
        blockAt(x, z).people.push([x, heightAt(x, z), z]);
        count++;
      }
    return count;
  }

  /** Rows of concrete steps up a grass bank, left of the line, with people on them. */
  function terrace(line: readonly [number, number][], rows: number): void {
    const [PIECE, APART] = [4, 1.7];
    line.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = line[i]!;
      const long = Math.hypot(x1 - x0, z1 - z0);
      const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
      const pieces = Math.round(long / PIECE);
      for (let k = 0; k < pieces; k++)
        for (let r = 0; r < rows; r++) {
          const [u, v] = [((k + 0.5) * long) / pieces, r * APART];
          const [x, z] = [x0 + dx * u + dz * v, z0 + dz * u - dx * v];
          if (!room.free(x, z, 1)) continue;
          const { faces, people } = blockAt(x, z);
          // The bank is drawn as if it rose evenly, whatever the ground does under it.
          const y = Math.max(heightAt(x, z), heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)) + 0.3 + r * 0.12;
          faces.box([x, y - 1, z], Math.atan2(dx, dz), [0.75, 1, long / pieces], '#b9b6ac', '#c9c6bc');
          for (let p = -PIECE / 2 + 0.4; p < PIECE / 2; p += 0.7) if (rng() < 0.5) people.push([x + dx * p, y, z + dz * p]);
        }
      for (let u = 0; u < long; u += 5) room.take(x0 + dx * u + dz * rows * APART * 0.5, z0 + dz * u - dx * rows * APART * 0.5, rows * APART * 0.5 + 1);
    });
  }

  /** People on the grass along a line, in twos and threes. */
  function standing(line: readonly [number, number][]): void {
    line.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = line[i]!;
      const long = Math.hypot(x1 - x0, z1 - z0);
      for (let u = 0; u < long; u += 0.9) {
        if (hash2(Math.floor(u / 7), i) < 0.35 || rng() < 0.35) continue;
        const off = (rng() - 0.5) * 7;
        const [x, z] = [x0 + ((x1 - x0) * u) / long - ((z1 - z0) / long) * off, z0 + ((z1 - z0) * u) / long + ((x1 - x0) / long) * off];
        if (room.free(x, z, 1)) blockAt(x, z).people.push([x, heightAt(x, z), z]);
      }
    });
  }

  const paved = [...(own?.paved ?? []), ...(own?.line ? [{ line: own.line, wide: own.wide! }] : [])];
  for (const { line, wide } of paved) keepClear(room, line, wide);
  const streets = look.country ? buildStreets(track.def.id, room, heightAt) : [];
  if (look.country) {
    keepRiverClear(track.def.id, room);
    buildHouses(track.def.id, room, siteOf);
  }
  // People need the infield of a speedway to park and to see across.
  const trees = look.plain || look.woodland ? [] : plantTrees(track, room, look.palette).filter(({ x, z }) => !speedway || (oval?.track ?? track).paths.main.project(x, z).lateral > 0);
  if (speedway) trees.push(...speedway.trees);
  if (plan?.light)
    for (const tree of trees) {
      const away = room.fromRoad(tree.x, tree.z, FAR_TREES[1]);
      if (away >= FAR_TREES[0]) tree.far = away < FAR_TREES[1] ? 1 : 2;
    }
  if (look.country) trees.push(...treesOf(track.def.id, room, look.palette));
  if (look.woodland) trees.push(...woodlandTrees(track.def.id, room, look.palette));
  const flat = [...streets, ...(look.country ? buildFlat(track.def.id, heightAt) : []), ...land.filter(({ name }) => name !== 'Trees')];
  for (const { line, wide } of paved) flat.push(paving(line, wide, heightAt));
  const woods = [...drawTrees({ heightAt }, trees, look.palette), ...land.filter(({ name }) => name === 'Trees')];
  for (const { from, to, side } of look.fences ?? []) watched.push({ from: main.wrap(from), to: main.wrap(from) + to - from, side: side === 'right' ? 1 : -1 });
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
    // Or the roofs would throw stripes of shadow on themselves.
    shadowSide: THREE.BackSide,
  });
  const buildings = [...blocks.values()]
    .filter(({ faces }) => faces.positions.length > 0)
    .map(({ faces }) => {
      const mesh = new THREE.Mesh(faces.build(), material);
      mesh.name = 'Trackside';
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  const lights: THREE.Mesh[] = [];
  if (lit.positions.length > 0) {
    const mesh = new THREE.Mesh(lit.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
    mesh.name = 'Lights';
    lights.push(mesh);
  }
  const solids = [...woods, ...buildings].map(({ geometry }) => ({
    positions: geometry.attributes.position!.array,
    index: null,
  }));
  const crowds = [...blocks.values()].filter(({ people }) => people.length > 0).map(({ people }) => drawPeople(people));
  const street = look.street || look.boards || look.fences || speedway ? buildStreet(track, barriers, tyres, watched, look) : [];
  if (oval) street.push(...buildStreet(oval.track, oval.barriers, () => null, [{ from: 0, to: oval.track.paths.main.length, side: 1 }], look).filter(({ name }) => name === 'Fence'));
  return { meshes: [...(speedway?.meshes ?? []), ...woods, ...buildings, ...flat, ...lights, ...crowds, ...street, ...drawTyres(track, tyres)], solids: [...solids, ...(speedway?.solids ?? [])] };
}

const TRUCKS = ['#f1f1ee', '#e3e5e7', '#c8262c', '#1f5fae', '#2d2f33', '#f2c230', '#f1f1ee'];

/** The same place, but with its front `v` further back (and starting `u` along it). */
const back = (site: Site, v: number, u = 0): Site => {
  const [x, z] = site.at(u, v);
  return new Site({ ...site.frame, x, z }, site.faces, site.heightAt);
};

/** The most the road bends within 30 m of a place. */
function tightest(main: TrackPath, s: number): number {
  let k = 0;
  for (let d = -30; d <= 30; d += 3) {
    const here = main.ks[main.indexAt(main.wrap(s + d))]!;
    if (Math.abs(here) > Math.abs(k)) k = here;
  }
  return k;
}

const SHIRTS = ['#d33b32', '#2e5aa8', '#f2c230', '#f4f4f0', '#2d2f33', '#3c8d4a', '#e2772b', '#7a3fa0', '#1f7fb8'].map(
  (c) => new THREE.Color(c),
);

export function drawPeople(people: readonly V3[]): THREE.InstancedMesh {
  const person = new THREE.BoxGeometry(0.5, 0.95, 0.4).translate(0, 0.47, 0).toNonIndexed();
  // Nobody sees the soles of their feet.
  for (const name of ['position', 'normal', 'uv']) {
    const a = person.getAttribute(name) as THREE.BufferAttribute;
    const kept = [...a.array].filter((_, i) => Math.floor(i / a.itemSize / 6) !== 3);
    person.setAttribute(name, new THREE.Float32BufferAttribute(kept, a.itemSize));
  }
  const mesh = new THREE.InstancedMesh(person, new THREE.MeshLambertMaterial(), people.length);
  const m = new THREE.Matrix4();
  people.forEach(([x, y, z], i) => {
    m.makeScale(1, 0.9 + hash2(i, 1) * 0.25, 1).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, SHIRTS[Math.floor(hash2(i, 2) * SHIRTS.length)]!);
  });
  mesh.name = 'Crowd';
  mesh.computeBoundingSphere();
  return mesh;
}

/** Stacks two deep where tyreWalls() says so. The front of them is where the barrier's would be. */
function drawTyres(track: Track, colourAt: TyreWalls): THREE.InstancedMesh[] {
  const { main } = track.paths;
  const barriers = barriersOf(track, runoff.width);
  const WIDE = 0.8;
  const stack = (profile: [r: number, y: number][]) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 6);
  const rows = [
    stack([[0.4, 0], [0.33, 0.36], [0.41, 0.72], [0.35, 1.08], [0.12, 1.0]]),
    // The row behind is plainer: mostly its top shows.
    stack([[0.4, 0], [0.36, 1.08], [0.12, 1.0]]),
  ];
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, side: THREE.DoubleSide });
  const groups = new Map<string, { row: number; stacks: { at: V3; colour: string }[] }>();
  for (const side of [-1, 1] as const) {
    const limits = side > 0 ? barriers.right : barriers.left;
    for (const row of [0, 1]) {
      let last: [number, number] | null = null;
      for (let s = row * 0.4; s < main.length; s += 0.1) {
        const colour = colourAt(s, side);
        if (!colour) continue;
        const lateral = side * (limits[main.indexAt(s)]! + WIDE / 2 + row * 0.7);
        const [x, z] = main.pointAt(s, lateral);
        const y = track.heightAt(x, z);
        // Not up the wall to another part of the lap.
        if (Math.abs(y - track.heightAt(...main.pointAt(s, side * (limits[main.indexAt(s)]! - 1)))) > TYRE_STEP) continue;
        // Side by side by real distance, whichever way the road bends.
        if (last && Math.hypot(x - last[0], z - last[1]) < WIDE) continue;
        last = [x, z];
        const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)},${row}`;
        const group = groups.get(key) ?? { row, stacks: [] };
        groups.set(key, group);
        group.stacks.push({ at: [x, y - 0.06, z], colour });
      }
    }
  }
  const m = new THREE.Matrix4();
  return [...groups.values()].map(({ row, stacks }) => {
    const mesh = new THREE.InstancedMesh(rows[row]!, material, stacks.length);
    stacks.forEach(({ at, colour }, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(...at));
      mesh.setColorAt(i, new THREE.Color(colour).offsetHSL(0, 0, (hash2(i, 41) - 0.5) * 0.05));
    });
    mesh.name = 'TyreWalls';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}
