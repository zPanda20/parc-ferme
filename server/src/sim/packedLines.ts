/** Racing lines as they travel: between processes, into files and over the web. Runs in Node and in a browser. */
import type { RacingLine, Track, TrackLines } from 'race-manager-3d-engine';

/** Without the track they belong to. */
export interface PackedLines {
  lines: Record<string, Omit<RacingLine, 'path'>>;
  rejoin: Record<string, Omit<RacingLine, 'path'>>;
}

const mapLines = <A, B>(lines: Record<string, A>, change: (line: A) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(lines).map(([id, line]) => [id, change(line)]));

export function pack({ lines, rejoin }: TrackLines): PackedLines {
  const strip = ({ path: _path, ...line }: RacingLine) => line;
  return { lines: mapLines(lines, strip), rejoin: mapLines(rejoin, strip) };
}

export function unpack({ lines, rejoin }: PackedLines, track: Track): TrackLines {
  const restore = (line: Omit<RacingLine, 'path'>) => ({ ...line, path: track.paths[line.pathId]! }) as RacingLine;
  return { lines: mapLines(lines, restore), rejoin: mapLines(rejoin, restore) };
}

/** Marks an array of 64-bit numbers in the JSON: its bytes in base64, so not one bit is lost. */
const FLOATS = '$f64';

export function linesToJson(lines: PackedLines): string {
  return JSON.stringify(lines, (_key, value: unknown) => {
    if (value instanceof Float64Array) {
      return { [FLOATS]: Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64') };
    }
    if (ArrayBuffer.isView(value)) throw new Error('Racing lines with a new kind of array: teach packedLines.ts about it.');
    return value;
  });
}

export function linesFromJson(json: string): PackedLines {
  return JSON.parse(json, (_key, value: unknown) => {
    const bytes = value !== null && typeof value === 'object' && (value as Record<string, unknown>)[FLOATS];
    if (typeof bytes !== 'string') return value;
    return new Float64Array(Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)).buffer);
  }) as PackedLines;
}
