/** A track with everything around it and its fixed cameras: what a race view needs before the cars. */
import { Track, type CameraDef } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld, type CameraSpot } from 'race-manager-3d-engine/director';
import { buildTrackModel } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { trackDef } from '../../../shared/track';
import { buildGround } from './ground';
import { buildLand, OVER_TOWN, type Land } from './land';
import { buildScenery } from './scenery';
import type { Roof } from './trackside/overpass';
import { paintAngola } from './trackside/angolaPaint';
import { paintBoards } from './trackside/boards';
import { buildHorizon } from './trackside/horizon';
import { lookOf, type Evening, type Look, type Night, type Palette } from './trackside/looks';
import { canGetWet } from './weatherLook';

/** Made by `npm run cameras`. */
const cameras = import.meta.glob<CameraDef[]>('../../../tracks/cameras/*.json', { eager: true, import: 'default' });

export interface World {
  track: Track;
  scene: THREE.Group;
  spots: CameraSpot[];
  /** What is too far away to get nearer to. It has to move along with the camera. */
  horizon: ReturnType<typeof buildHorizon>;
  palette: Palette;
  /** The real land around it, for circuits that have it. */
  land: Land | null;
  /** What moving cameras keep above, if not simply the ground of the track. */
  floors: Pick<Land, 'floorAt' | 'floorUnderHelicopter'> | null;
  /** What the cars have to be seen through from above: the roof of a tunnel, or a road over the lap. */
  roof: Roof | null;
  /** How near and far the haze starts and ends (m), if not as usual. */
  haze: Look['haze'];
  /** Set if the race is at sunset. */
  evening?: Evening;
  /** Set if the race is at night. */
  night?: Night;
}

let latest: { id: string; world: World } | null = null;

/**
 * Takes up to a few seconds on a long track, so the lobby asks for it ahead of the race.
 * Keeps the last one, for the next race there.
 */
export function worldFor(id: string): World {
  if (latest?.id !== id) latest = { id, world: build(id) };
  return latest.world;
}

function build(id: string): World {
  const track = new Track({ ...trackDef(id), cameras: cameras[`../../../tracks/cameras/${id}.json`] ?? [] });
  const look = lookOf(id);
  const { palette } = look;
  const land = buildLand(track);
  const scenery = buildScenery(track, land);
  paintBoards(scenery.group, look.towns, look.banners);
  paintAngola(scenery.group);
  const scene = new THREE.Group();
  const roads = buildTrackModel(track);
  roads.traverse((o) => {
    if (!o.name.startsWith('Road_')) return;
    const road = o as Parameters<typeof canGetWet>[0];
    if (look.road && o.name.startsWith('Road_main_')) road.material.color.set(look.road);
    // Where the pit lane leaves and joins, two colours lie in the same place: the lap's is on top.
    else if (look.road) Object.assign(road.material, { polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 120 });
    canGetWet(road);
  });
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  scene.add(...(land ? [land.ground, ...(land.roof ? [land.roof] : [])] : [scenery.ground?.mesh ?? buildGround(track, palette.grass, scenery.ground)]), roads, scenery.group);
  const horizon = buildHorizon(look);
  horizon.position.y = scenery.group.getObjectByName('Land')!.position.y;
  scene.add(horizon);
  const heightAt = track.heightAt.bind(track);
  const floors = land ?? (look.over ? { floorAt: heightAt, floorUnderHelicopter: (x: number, z: number, y: number) => Math.max(heightAt(x, z), y + OVER_TOWN) } : null);
  return { track, scene, spots: buildCameraSpots(track, trackWorld(track, [...scenery.solids, ...(land?.solids ?? [])])), horizon, palette, land, floors, roof: land ? { over: land.over, covers: land.inTunnel } : scenery.roof, haze: look.haze, evening: look.evening, night: look.night };
}

/** Gives back what the graphics card holds. The world can be shown again: it is uploaded anew. */
export function unload({ scene }: World): void {
  scene.removeFromParent();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object instanceof THREE.InstancedMesh) object.dispose();
    (object.geometry as THREE.BufferGeometry).dispose();
    for (const material of [object.material].flat() as THREE.Material[]) {
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    }
  });
}
