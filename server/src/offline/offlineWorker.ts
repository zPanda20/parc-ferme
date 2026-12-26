/** The file the offline game's Web Worker runs. client/src/offline/localConnection.ts starts it. */
import { buildLines, type Track, type TrackLines } from 'race-manager-3d-engine';
import { rulesFor } from '../../../rules';
import type { CarType } from '../../../shared/carSetup';
import type { ServerMessage } from '../../../shared/protocol';
import { engineSim } from '../sim/engine';
import { linesFromJson, unpack } from '../sim/packedLines';
import type { OfflineCommand, OfflineStart, ToOffline } from './messages';
import { startOffline } from './offlineGame';

/** The part of a Web Worker's global scope this needs. */
const scope = globalThis as unknown as {
  postMessage(message: ServerMessage): void;
  onmessage: ((e: { data: ToOffline }) => void) | null;
};

async function linesFrom(url: string | null, track: Track, cars: CarType): Promise<TrackLines> {
  if (url) {
    try {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
      return unpack(linesFromJson(await answer.text()), track);
    } catch (error) {
      console.warn('The prepared racing lines did not load. Working them out here.', error);
    }
  }
  return buildLines(rulesFor(cars), track);
}

let command: (command: OfflineCommand) => void = () => undefined;

async function start(message: OfflineStart): Promise<void> {
  try {
    const sim = engineSim((track, cars) => linesFrom(message.linesUrl, track, cars));
    command = await startOffline(sim, message, (m) => scope.postMessage(m));
  } catch (error) {
    console.error(error);
    scope.postMessage({ type: 'error', code: 'server-error' });
  }
}

scope.onmessage = ({ data }) => {
  if (data.type === 'offlineStart') void start(data);
  else command(data);
};
