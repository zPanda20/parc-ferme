import { readFileSync } from 'node:fs';
import { createRaceContext, Track, type TrackDef } from 'race-manager-3d-engine';
import { expect, test } from 'vitest';
import { openWheel } from '../rules/openwheel';

test('hills and banking change how fast cars can go on a real circuit', () => {
  const track = new Track(JSON.parse(readFileSync('tracks/watkins-glen-short.json', 'utf8')) as TrackDef);
  /** The slowest a car has to go through The 90, which is banked at about 6 degrees. */
  const slowest = (slopes: boolean) => {
    const { path, vCap } = createRaceContext(track, { ...openWheel, slopes }).lines.main!;
    return Math.min(...vCap.slice(path.indexAt(310), path.indexAt(390)));
  };
  expect(openWheel.slopes).toBe(true);
  expect(slowest(true)).toBeGreaterThan(slowest(false) + 2);
}, 60_000);
