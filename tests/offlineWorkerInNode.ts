/** Runs the offline game's Web Worker file in a Node thread: gives it the two things it uses of a browser's worker. */
import { parentPort } from 'node:worker_threads';

const scope = globalThis as unknown as { postMessage(message: unknown): void; onmessage(e: { data: unknown }): void };
scope.postMessage = (message) => parentPort!.postMessage(message);
await import('../server/src/offline/offlineWorker');
parentPort!.on('message', (data) => scope.onmessage({ data }));
