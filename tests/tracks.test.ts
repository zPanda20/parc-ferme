import { readdirSync, readFileSync } from 'node:fs';
import { Track } from 'race-manager-3d-engine';
import { describe, expect, test } from 'vitest';
import { TRACKS, trackDef } from '../shared/track';

type Point = [number, number];
interface TrackFile {
  id: string;
  paths: Record<'main' | 'pit', { closed: boolean; width: number; points: Point[] }>;
  elevation: { profiles: Record<'main' | 'pit', number[]>; banks: Record<string, number>[] };
  grid: { slots: number; frontRowGap: number; rowSpacing: number; perRow: number };
  data: { officialLength: number; turns: { s: number }[]; pitBoxes: { from: number; spacing: number; count: number }; pitLimit: { from: number; to: number }; pitStops: string; safetyCarLines: [number, number] };
}

const files = readdirSync('tracks').filter((f) => f.endsWith('.json') && f !== 'test-circuit.json');
// Laps that may differ more from the official length: Dijon's real road is shorter than its published lap (docs/tracks.md), Pergusa's follows the middle of a wide road, Norisring, Surfers Paradise, Long Beach, Bern, Berlin, Hong Kong, Seoul, London and Montreal's streets are drawn by hand, Punta del Este's is that of an older layout with two corners more, Santiago's follows Luke's map (docs/tracks.md), and ovals are officially measured nearer the inside.
const LENGTH_WITHIN: Record<string, number> = { 'enna-pergusa': 0.008, dijon: 0.022, norisring: 0.008, berlin: 0.01, 'berlin-clockwise': 0.01, 'surfers-paradise': 0.013, 'long-beach': 0.017, bern: 0.014, 'hong-kong': 0.01, 'sao-paulo': 0.007, 'new-york': 0.023, seoul: 0.007, london: 0.01, 'montreal-street': 0.013, 'punta-del-este': 0.029, santiago: 0.033, daytona: 0.006, 'indianapolis-oval': 0.012, 'chicagoland-oval': 0.012, 'kansas-oval': 0.012, 'dover-oval': 0.03, 'las-vegas-oval': 0.008, 'bristol-oval': 0.02, 'charlotte-oval': 0.024, 'pocono-oval': 0.01 };
const STEEP: Record<string, number> = { daytona: 36, 'daytona-oval': 36, indianapolis: 13, 'indianapolis-oval': 11, 'michigan-oval': 19, 'auto-club-oval': 16, 'chicagoland-oval': 20, 'kansas-oval': 20, 'dover-oval': 24, 'las-vegas-oval': 22, 'homestead-oval': 20, 'bristol-oval': 28, 'charlotte-oval': 26, 'charlotte-roval': 26, 'talladega-oval': 36, 'pocono-oval': 13 }; // degrees; the ovals' turns are banked at 31, 9, 18, 14, 18, 18, 23, 20, 19, 26, 24, 33 and 11
const PIT_ANGLE: Record<string, number> = { spa: 22 }; // degrees; Spa's lane leaves in the middle of the chicane
const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + gap(points[i]!, p), 0);

test('all sixty-three layouts are there', () => expect(files).toHaveLength(63));

test('Bern starts from a line of its own, on the way up Laubeggstrasse, and its boxes are beside the finish', () => {
  const track = new Track(trackDef('bern'));
  const { main, pit } = track.paths;
  for (const { x, z } of track.gridSlots()) {
    const { s } = main.project(x, z);
    expect(s).toBeGreaterThan(main.length - 489 - 130);
    expect(s).toBeLessThan(main.length - 480);
  }
  const { from } = track.def.data!.pitBoxes as { from: number };
  expect(main.project(...pit!.pointAt(from)).s).toBeGreaterThan(main.length - 120);
});

test('Rome starts on Via Cristoforo Colombo, long before its finish line, and dips under that road again after turn 14', () => {
  const track = new Track(trackDef('rome'));
  const { main } = track.paths;
  for (const { x, z } of track.gridSlots()) {
    const { s } = main.project(x, z);
    expect(s).toBeGreaterThan(main.length - 924 - 130);
    expect(s).toBeLessThan(main.length - 915);
  }
  const heights = Array.from({ length: Math.floor(main.length / 4) }, (_, i) => track.heightOn('main', i * 4, ...main.pointAt(i * 4)));
  const lowest = heights.indexOf(Math.min(...heights)) * 4;
  expect(lowest).toBeGreaterThan(640);
  expect(lowest).toBeLessThan(830);
  expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(21.6, 0);
});

test('Paris starts on Boulevard des Invalides, after its last corner, and climbs to the dome', () => {
  const track = new Track(trackDef('paris'));
  const { main } = track.paths;
  const turns = track.def.data!.turns as { number: number; s: number }[];
  const at = (number: number) => turns.find((t) => t.number === number)!.s;
  for (const { x, z } of track.gridSlots()) {
    const { s } = main.project(x, z);
    expect(s).toBeGreaterThan(at(14));
    expect(s).toBeLessThan(at(1) - 250);
  }
  const height = (s: number) => track.heightOn('main', s, ...main.pointAt(s));
  expect(height(at(3)) - height(at(12))).toBeCloseTo(5.2, 0);
});

test('São Paulo starts in the Sambadrome, takes its pit lane from turn 10 past turn 11, and dips after turn 8', () => {
  const track = new Track(trackDef('sao-paulo'));
  const { main, pit } = track.paths;
  // Turn 1 is the end of the straight that starts at turn 11.
  const turns = track.def.data!.turns as { number: number; s: number }[];
  const at = (number: number) => turns.find((t) => t.number === number)!.s;
  expect(turns.map((t) => t.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const { x, z } of track.gridSlots()) expect(main.project(x, z).s).toBeGreaterThan(at(11) + 50);
  expect(main.project(...pit!.pointAt(0)).s).toBeGreaterThan(at(10));
  expect(main.project(...pit!.pointAt(0)).s).toBeLessThan(at(11));
  expect(main.project(...pit!.pointAt(pit!.length)).s).toBeGreaterThan(at(11));
  const heights = Array.from({ length: Math.floor(main.length / 4) }, (_, i) => track.heightOn('main', i * 4, ...main.pointAt(i * 4)));
  const lowest = heights.indexOf(Math.min(...heights)) * 4;
  expect(lowest).toBeGreaterThan(at(8) + 50);
  expect(lowest).toBeLessThan(at(8) + 170);
  expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(2.8, 0);
});

test('Seoul starts on Olympic-ro, before its hairpin, long before the finish line', () => {
  const track = new Track(trackDef('seoul'));
  const { main } = track.paths;
  const hairpin = (track.def.data!.turns as { number: number; s: number }[]).find((t) => t.number === 18)!.s;
  for (const { x, z } of track.gridSlots()) {
    const { s } = main.project(x, z);
    expect(s).toBeGreaterThan(main.length - 654 - 130);
    expect(s).toBeLessThan(hairpin - 250);
  }
});

test('Berlin is the same road in both directions, with its corners and pit lane the other way round', () => {
  const [one, other] = ['berlin', 'berlin-clockwise'].map((id) => new Track(trackDef(id))) as [Track, Track];
  const { main } = one.paths;
  const back = other.paths.main;
  expect(Math.abs(main.length - back.length)).toBeLessThan(1);
  for (let s = 0; s < main.length; s += 25) {
    const at = back.project(...main.pointAt(s));
    expect(at.dist).toBeLessThan(0.3);
    expect(Math.abs(back.halfAt(at.s) - main.halfAt(s))).toBeLessThan(0.3);
    const [a, b] = [main.sample(s), back.sample(at.s)];
    expect(a.tx * b.tx + a.tz * b.tz).toBeLessThan(-0.99);
  }
  const corners = (track: Track) => (track.def.data!.turns as { number: number; s: number }[]).map(({ s }) => track.paths.main.pointAt(s));
  const reversed = corners(other).reverse();
  corners(one).forEach(([x, z], i) => expect(Math.hypot(x - reversed[i]![0], z - reversed[i]![1])).toBeLessThan(5));
});

test('the lobby lists every track file once', () => {
  const ids = files.map((f) => f.replace('.json', ''));
  expect(TRACKS.map((t) => t.id).sort()).toEqual([...ids, 'test-circuit'].sort());
});

test.each(TRACKS.map((t) => t.id))('%s has its TV cameras, all on the lap', (id) => {
  const cameras = JSON.parse(readFileSync(`tracks/cameras/${id}.json`, 'utf8'));
  const track = new Track({ ...trackDef(id), cameras });
  expect(cameras.length).toBeGreaterThan(5);
  for (const c of cameras) {
    const { length } = track.paths[c.path]!;
    expect(c.s).toBeGreaterThanOrEqual(0);
    expect(c.s).toBeLessThanOrEqual(length);
    expect(c.aim).toBeLessThanOrEqual(length);
    expect(c.height).toBeGreaterThan(0);
  }
});

test.each(['daytona', 'daytona-oval', 'indianapolis', 'indianapolis-oval', 'michigan-oval', 'milwaukee-oval', 'auto-club-oval', 'chicagoland-oval', 'kansas-oval', 'dover-oval', 'las-vegas-oval', 'homestead-oval', 'bristol-oval', 'charlotte-oval', 'charlotte-roval', 'talladega-oval', 'pocono-oval'])('%s runs smoothly along its oval', (id) => {
  const track = new Track(trackDef(id));
  const { main } = track.paths;
  const { runs } = track.def.data!.oval as { runs: [number, number][] };
  for (const [from, to] of runs)
    // Where the lap turns onto the oval and off it, it bends more.
    for (let s = from + 150; s < (to > from ? to : to + main.length) - 150; s += 5)
      expect(Math.abs(main.sample(s).k), `${id} at ${main.wrap(s)}`).toBeLessThan(1 / (({ 'milwaukee-oval': 120, 'dover-oval': 120, 'bristol-oval': 65 } as Record<string, number>)[id] ?? 180)); // short ovals: their turns have a radius of about 130 and 75 m
});

test.each([['daytona', 4023], ['indianapolis', 4023], ['charlotte-roval', 2359]] as const)('%s shows its whole oval, on the same tarmac as the lap', (id, long) => {
  const track = new Track(trackDef(id));
  const oval = track.otherRoads.oval!;
  const { main } = track.paths;
  expect(Math.abs(oval.length / long - 1)).toBeLessThan(0.012);
  const { runs } = track.def.data!.oval as { runs: [number, number][] };
  for (const [from, to] of runs)
    for (let s = from + 150; s < (to > from ? to : to + main.length) - 150; s += 20) {
      const at = oval.project(...main.pointAt(main.wrap(s)));
      expect(at.dist).toBeLessThan(0.3);
      expect(Math.abs(oval.halfAt(at.s) - main.halfAt(main.wrap(s)))).toBeLessThan(0.3);
    }
});

describe.each(files)('%s', (file) => {
  const track = JSON.parse(readFileSync(`tracks/${file}`, 'utf8')) as TrackFile;
  const { main, pit } = track.paths;
  const lap = lengthOf([...main.points, main.points[0]!]);
  const pitLength = lengthOf(pit.points);

  test('is named after its file and starts at the start line', () => {
    expect(`${track.id}.json`).toBe(file);
    expect(main.closed).toBe(true);
    expect(main.points[0]).toEqual([0, 0]);
  });

  test('has the real lap length, to half a percent unless noted above', () => {
    expect(Math.abs(lap / track.data.officialLength - 1)).toBeLessThan(LENGTH_WITHIN[track.id] ?? 0.005);
  });

  test('has no gaps or doubled points', () => {
    for (const points of [[...main.points, main.points[0]!], pit.points]) {
      for (let i = 1; i < points.length; i++) {
        const d = gap(points[i - 1]!, points[i]!);
        expect(d).toBeGreaterThan(1);
        expect(d).toBeLessThan(13);
      }
    }
  });

  test('climbs smoothly, and ends the lap at the height it started', () => {
    const h = track.elevation.profiles.main;
    const step = lap / h.length;
    h.forEach((y, i) => expect(Math.abs(h[(i + 1) % h.length]! - y) / step).toBeLessThan(0.25));
  });

  test('has only finite numbers for its banking, none steeper than 10 degrees unless the real one is', () => {
    const steepest = STEEP[track.id] ?? 10;
    for (const bank of track.elevation.banks) {
      for (const v of Object.values(bank).flat(2)) expect(Number.isFinite(v)).toBe(true);
      expect(Math.abs(bank.slope!)).toBeLessThan(Math.tan((steepest * Math.PI) / 180));
    }
  });

  test('has a pit lane that leaves and joins the lap, with a box for each of 12 teams', () => {
    for (const end of [pit.points[0]!, pit.points.at(-1)!]) {
      expect(Math.min(...main.points.map((p) => gap(p, end)))).toBeLessThan(main.width / 2);
    }
    const { from, spacing, count } = track.data.pitBoxes;
    expect(count).toBe(12);
    expect(from).toBeGreaterThan(0);
    expect(from + spacing * (count - 1)).toBeLessThan(pitLength);
  });

  test('has pit boxes far enough apart, inside the speed limit lines', () => {
    const { pitBoxes, pitLimit, pitStops } = track.data;
    expect(pitBoxes.spacing).toBeGreaterThanOrEqual(15);
    expect(pitLimit.from).toBeGreaterThan(0);
    expect(pitLimit.from).toBeLessThan(pitBoxes.from);
    expect(pitLimit.to).toBeGreaterThan(pitBoxes.from + pitBoxes.spacing * (pitBoxes.count - 1));
    expect(pitLimit.to).toBeLessThan(pitLength);
    expect(['f1', 'photo', 'estimate']).toContain(pitStops);
  });

  test('has a pit lane that runs almost along the lap where they meet', () => {
    const heading = (a: Point, b: Point) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (const [a, b, end] of [[pit.points[0]!, pit.points[1]!, 0], [pit.points.at(-2)!, pit.points.at(-1)!, 1]] as const) {
      const i = main.points.reduce((best, p, j) => (gap(p, [a, b][end]!) < gap(main.points[best]!, [a, b][end]!) ? j : best), 0);
      const lapHeading = heading(main.points.at(i - 1)!, main.points[(i + 1) % main.points.length]!);
      const turn = Math.abs(Math.atan2(Math.sin(heading(a, b) - lapHeading), Math.cos(heading(a, b) - lapHeading)));
      expect((turn * 180) / Math.PI).toBeLessThan(PIT_ANGLE[track.id] ?? 8);
    }
  });

  test('has a grid for 24 cars, and its corners in order', () => {
    expect(track.grid.slots).toBe(24);
    const s = track.data.turns.map((t) => t.s);
    expect(s).toEqual([...s].sort((a, b) => a - b));
    expect(s.at(-1)!).toBeLessThan(lap);
  });
});
