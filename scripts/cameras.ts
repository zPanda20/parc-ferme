/**
 * Places the fixed TV cameras of every track, or of those named, and writes them to
 * tracks/cameras/<id>.json. The engine can do this in the browser, but on a long track that takes
 * half a minute. Run it again after changing a track's shape or client/src/race/scenery.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Track, type CameraDef, type TrackDef } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld, type CameraSpot } from 'race-manager-3d-engine/director';
import { buildLand } from '../client/src/race/land';
import { buildScenery } from '../client/src/race/scenery';
import { TRACKS } from '../shared/track';

const round = (v: number) => Math.round(v * 100) / 100;

function placeOf(track: Track, spot: CameraSpot): CameraDef {
  // On whichever route it points at.
  const aims = track.routes.map((path) => ({ path, ...track.paths[path]!.project(spot.aimX, spot.aimZ) }));
  const aim = aims.reduce((best, a) => (a.dist < best.dist - 0.1 ? a : best));
  const at = track.paths[aim.path]!.project(spot.x, spot.z);
  return {
    kind: spot.kind,
    path: aim.path,
    s: round(at.s),
    lateral: round(at.lateral),
    height: round(spot.y - track.heightAt(spot.x, spot.z)),
    aim: round(aim.s),
  };
}

const wanted = process.argv.slice(2);
for (const { id } of TRACKS) {
  if (wanted.length > 0 && !wanted.includes(id)) continue;
  // From the file itself, so that cameras placed earlier don't stop new ones.
  const track = new Track(JSON.parse(readFileSync(`tracks/${id}.json`, 'utf8')) as TrackDef);
  const land = buildLand(track);
  const solids = [...buildScenery(track, land?.sea).solids, ...(land?.solids ?? [])];
  const spots = buildCameraSpots(track, trackWorld(track, solids));
  const lines = spots.map((spot) => `  ${JSON.stringify(placeOf(track, spot))}`);
  writeFileSync(`tracks/cameras/${id}.json`, `[\n${lines.join(',\n')}\n]\n`);
  console.log(`${id}: ${spots.length} cameras`);
}
