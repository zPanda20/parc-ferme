import { barriersOf, Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { buildScenery } from '../client/src/race/scenery';
import { openWheel } from '../rules/openwheel';
import { apronBeside, roomBeside } from '../rules/openwheel/runoff';
import { trackDef, TRACKS } from '../shared/track';

test.each(TRACKS.map((t) => [t.id, t] as const))('there is room beside the road at %s', (_, def) => {
  const track = new Track(def);
  const { left, right } = barriersOf(track, openWheel.runoff!.width);
  const { halves } = track.paths.main;
  const room = [left, right].flatMap((at) => [...at].map((r, i) => r - halves[i]!));
  expect(Math.min(...room)).toBeGreaterThanOrEqual(0);
  // An oval has a wall right along the outside.
  if (def.id.endsWith('-oval')) return;
  // The pit lane and other parts of the lap take some of it, but not much.
  const narrow: Record<string, number> = { norisring: 2, monaco: 1.4, 'enna-pergusa': 3, berlin: 0.4, seoul: 0.4, 'berlin-clockwise': 0.4, 'new-york': 0.4, 'punta-del-este': 0.9, 'hong-kong': 0.9, 'montreal-street': 0.6, 'charlotte-roval': 0.9, london: 0.4, 'shuto-c1': 0.4 }; // the Roval has its oval's wall along more than half of the lap
  // Walls stand right beside the streets in a town.
  const least = narrow[def.id as string] ?? (def.data?.walls ? 1.2 : 4);
  expect(room.filter((r) => r >= least).length / room.length).toBeGreaterThan(0.6);
});

test('the Wall of Champions is right beside the road, on the outside only', () => {
  const track = new Track(trackDef('montreal'));
  expect(roomBeside(track, 4100, 1)).toBeLessThan(2);
  expect(roomBeside(track, 4100, -1)).toBe(5);
});

test('walls that run over the start line are there on both sides of it', () => {
  const track = new Track(trackDef('daytona'));
  for (const s of [5700, 10]) expect(roomBeside(track, s, 1)).toBeLessThan(2);
  expect(roomBeside(track, 1500, 1)).toBe(15);
});

test('an oval has its wall on the outside and its apron on the inside, whichever way it is driven', () => {
  const daytona = new Track(trackDef('daytona-oval'));
  expect(roomBeside(daytona, 1000, 1)).toBe(1);
  expect(apronBeside(daytona, 1000, 1)).toBe(0);
  expect(apronBeside(daytona, 1000, -1)).toBe(7.5);
  // Indianapolis's road course uses its oval the other way round.
  expect(roomBeside(new Track(trackDef('indianapolis-oval')), 0, 1)).toBe(1);
  expect(roomBeside(new Track(trackDef('indianapolis')), 0, -1)).toBe(1);
  expect(apronBeside(new Track(trackDef('daytona')), 1500, -1)).toBe(0);
  // Kansas's apron is wider in turns 1 and 2 than in turns 3 and 4.
  const kansas = new Track(trackDef('kansas-oval'));
  expect(apronBeside(kansas, 740, -1)).toBeCloseTo(13, 0);
  expect(apronBeside(kansas, 1800, -1)).toBe(7.3);
  expect(apronBeside(kansas, 740, 1)).toBe(0);
});

test('at an airport the runways that go on are run-off, with grass beside the rest', () => {
  const track = new Track(trackDef('cleveland'));
  // Straight on at turn 3, along the main runway.
  expect(apronBeside(track, 1100, -1)).toBeGreaterThan(25);
  expect(roomBeside(track, 1100, -1)).toBeGreaterThan(25);
  // Beside the start straight.
  expect(apronBeside(track, 300, 1)).toBeLessThan(0.1);
  expect(roomBeside(track, 300, 1)).toBe(15);
});

test.each(['test-circuit', 'daytona', 'indianapolis-oval', 'michigan-oval', 'milwaukee-oval', 'auto-club-oval', 'chicagoland-oval', 'kansas-oval', 'dover-oval', 'las-vegas-oval', 'homestead-oval', 'bristol-oval', 'charlotte-oval', 'charlotte-roval', 'talladega-oval', 'pocono-oval', 'barcelona', 'monza', 'spa', 'norisring', 'suzuka', 'surfers-paradise', 'mount-panorama', 'imola', 'long-beach', 'bern', 'hong-kong', 'marrakesh', 'rome', 'santiago', 'sao-paulo', 'seoul', 'paris', 'brno', 'berlin', 'berlin-clockwise', 'enna-pergusa', 'dijon', 'cleveland', 'new-york', 'montreal-street', 'london'])('the barriers people see stand where cars are stopped at %s', (id) => {
  const track = new Track(trackDef(id));
  const { group } = buildScenery(track);
  group.updateMatrixWorld(true);
  const { main, pit } = track.paths;
  const { left, right } = barriersOf(track, openWheel.runoff!.width);
  for (const [side, at] of [[-1, left], [1, right]] as const)
    for (let s = 20; s < main.length; s += 97) {
      const stop = at[main.indexAt(s)]!;
      // There is none where the pit lane splits off or joins.
      const joins = [-6, 0, 6].some((ds) => {
        const [px, pz] = main.pointAt(main.wrap(s + ds), side * at[main.indexAt(main.wrap(s + ds))]!);
        return pit && pit.project(px, pz).dist < pit.width / 2 + 0.55;
      });
      if (joins) continue;
      // Straight down onto the top of the barrier, which is drawn in pieces, so it can be a little to the side.
      // Tyre walls are round stacks, 0.8 m wide, with gaps between them: look half a stack along too, which outside a tight bend is a shorter way along the lap.
      const places = [0, 0.4, -0.4, 0.2, -0.2].flatMap((along) => [0.2, -0.2, 0.6].map((off) => [main.wrap(s + along), off] as const));
      const found = places.some(([s, off]) => {
        const [x, z] = main.pointAt(s, side * (stop + off));
        const ground = track.heightOn('main', s, x, z);
        const down = new THREE.Raycaster(new THREE.Vector3(x, ground + 50, z), new THREE.Vector3(0, -1, 0));
        return down.intersectObject(group, true).some((hit) => Math.abs(hit.point.y - ground - 0.95) < 0.25);
      });
      expect(found, `${side < 0 ? 'left' : 'right'} at ${s} m`).toBe(true);
    }
});
