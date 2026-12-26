/** Stands in for the WebSocket (net/connection.ts): the same messages, but the race runs in a Web Worker of this page. */
import type { OfflineStart, ToOffline } from '../../../server/src/offline/messages';
import type { ServerMessage } from '../../../shared/protocol';

/** Written by scripts/offlineLines.ts. Only the build for a website is sure to have the current ones. */
const LINES: Record<string, string> = import.meta.env.VITE_OFFLINE
  ? import.meta.glob<string>('../../../var/offline-lines/*.json', { eager: true, query: '?url', import: 'default' })
  : {};

export class LocalConnection {
  private readonly worker = new Worker(new URL('../../../server/src/offline/offlineWorker.ts', import.meta.url), {
    type: 'module',
  });

  constructor(start: Pick<OfflineStart, 'trackId' | 'cars' | 'laps' | 'weather' | 'seed' | 'driverId' | 'strategy' | 'car'>, receive: (message: ServerMessage) => void) {
    this.worker.onmessage = (e: MessageEvent<ServerMessage>) => receive(e.data);
    // The worker's file didn't load. What goes wrong later, it reports itself.
    this.worker.onerror = () => receive({ type: 'error', code: 'server-error' });
    const lines = LINES[`../../../var/offline-lines/${start.trackId}.${start.cars ?? 'open-wheel'}.json`];
    // In full: the worker's file is in another folder.
    const linesUrl = lines ? new URL(lines, document.baseURI).href : null;
    this.send({ type: 'offlineStart', ...start, linesUrl });
  }

  send(message: ToOffline): boolean {
    this.worker.postMessage(message);
    return true;
  }

  close(): void {
    this.worker.terminate();
  }
}
