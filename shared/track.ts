/** The circuits, in the engine's track format (its docs/API.md, "Tracks"). */
import type { TrackDef } from 'race-manager-3d-engine';
import testCircuit from '../tracks/test-circuit.json';

const TRACKS: Record<string, TrackDef> = { [testCircuit.id]: testCircuit as unknown as TrackDef };
export const DEFAULT_TRACK = testCircuit.id;

export function trackDef(id: string): TrackDef {
  const def = TRACKS[id];
  if (!def) throw new Error(`Unknown track '${id}'.`);
  return def;
}
