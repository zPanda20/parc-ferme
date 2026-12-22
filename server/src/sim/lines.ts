/**
 * The racing lines and corner speeds of a track. Working them out takes from seconds to minutes, so
 * it happens in a process of its own (linesWorker.ts) at low priority, one track at a time, and
 * the result is kept in a file.
 */
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { constants, setPriority } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deserialize, serialize } from 'node:v8';
import { ENGINE_VERSION, type RacingLine, type Track, type TrackLines } from 'race-manager-3d-engine';
import { openWheel } from '../../../rules/openwheel';

/** Lines as they travel between processes and into files: without the track they belong to. */
export interface PackedLines {
  lines: Record<string, Omit<RacingLine, 'path'>>;
  rejoin: Record<string, Omit<RacingLine, 'path'>>;
}

const FOLDER = process.env.LINES_DIR ?? resolve(import.meta.dirname, '../../../var/lines');
const WORKER = resolve(import.meta.dirname, 'linesWorker.ts');

const mapLines = <A, B>(lines: Record<string, A>, change: (line: A) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(lines).map(([id, line]) => [id, change(line)]));

export function pack({ lines, rejoin }: TrackLines): PackedLines {
  const strip = ({ path: _path, ...line }: RacingLine) => line;
  return { lines: mapLines(lines, strip), rejoin: mapLines(rejoin, strip) };
}

function unpack({ lines, rejoin }: PackedLines, track: Track): TrackLines {
  const restore = (line: Omit<RacingLine, 'path'>) => ({ ...line, path: track.paths[line.pathId]! }) as RacingLine;
  return { lines: mapLines(lines, restore), rejoin: mapLines(rejoin, restore) };
}

/** Changes with everything the lines depend on. */
function fileFor(track: Track): string {
  const { id, version, vehicle, surfaces } = openWheel;
  const inputs = JSON.stringify([ENGINE_VERSION, id, version, vehicle, surfaces, track.def]);
  return join(FOLDER, `${track.def.id}-${createHash('sha256').update(inputs).digest('hex').slice(0, 16)}.bin`);
}

let queue: Promise<unknown> = Promise.resolve();

export async function linesFor(track: Track): Promise<TrackLines> {
  const file = fileFor(track);
  try {
    return unpack(deserialize(await readFile(file)) as PackedLines, track);
  } catch {
    // Not there, or not readable: work them out.
  }
  const work = queue.then(() => workOut(track.def.id));
  queue = work.catch(() => undefined);
  const packed = await work;
  try {
    await mkdir(FOLDER, { recursive: true });
    // Another server may be writing the same one: a rename is all or nothing.
    const draft = `${file}.${process.pid}`;
    await writeFile(draft, serialize(packed));
    await rename(draft, file);
  } catch (error) {
    console.warn(`Could not keep the racing lines of ${track.def.id}; they will be worked out again next time.`, error);
  }
  return unpack(packed, track);
}

function workOut(trackId: string): Promise<PackedLines> {
  return new Promise((done, fail) => {
    const tsx = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
    const child = fork(WORKER, [trackId], { execArgv: ['--import', tsx], serialization: 'advanced' });
    if (child.pid) {
      try {
        // Races that are on come first.
        setPriority(child.pid, constants.priority.PRIORITY_LOW);
      } catch {
        // Not allowed here. It only means the work competes with the races.
      }
    }
    const stop = () => child.kill();
    process.once('exit', stop);
    child.once('message', (lines) => done(lines as PackedLines));
    child.once('error', fail);
    child.once('exit', (code) => {
      process.off('exit', stop);
      // After a message this changes nothing.
      fail(new Error(`Working out the racing lines of ${trackId} stopped (${code}).`));
    });
  });
}
