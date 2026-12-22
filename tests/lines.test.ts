import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildLines, Track } from 'race-manager-3d-engine';
import { expect, test } from 'vitest';
import { openWheel } from '../rules/openwheel';
import { DEFAULT_TRACK, trackDef } from '../shared/track';

const folder = mkdtempSync(join(tmpdir(), 'parc-ferme-lines-'));
process.env.LINES_DIR = folder;
const { linesFor } = await import('../server/src/sim/lines');

test("racing lines from the other process and from the file are the engine's own", async () => {
  const track = new Track(trackDef(DEFAULT_TRACK));
  const expected = buildLines(openWheel, track);
  expect(await linesFor(track)).toEqual(expected);
  const [file] = readdirSync(folder);
  expect(await linesFor(track)).toEqual(expected);

  writeFileSync(join(folder, file!), 'half a file');
  expect(await linesFor(track)).toEqual(expected);
  expect(readdirSync(folder)).toEqual([file]);
});
