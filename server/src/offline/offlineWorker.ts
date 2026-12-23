/** The file the offline game's Web Worker runs. client/src/offline/localConnection.ts starts it. */
import { buildLines, type Track, type TrackLines } from 'race-manager-3d-engine';
import { openWheel } from '../../../rules/openwheel';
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

async function linesFrom(url: string | null, track: Track): Promise<TrackLines> {
  if (url) {
    try {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
      return unpack(linesFromJson(await answer.text()), track);
    } catch (error) {
      console.warn('The prepared racing lines did not load. Working them out here.', error);
    }
  }
  return buildLines(openWheel, track);
}

let command: (command: OfflineCommand) => void = () => undefined;

async function start(message: OfflineStart): Promise<void> {
  try {
    const sim = engineSim((track) => linesFrom(message.linesUrl, track));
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
