/** The HTTP and WebSocket server. `startServer` is also what the tests run. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol';
import { DEFAULT_TRACK } from '../../shared/track';
import { Database } from './db/database';
import { RaceStore } from './db/raceStore';
import { RoomStore } from './db/roomStore';
import { Session } from './net/session';
import { RoomRegistry } from './rooms/registry';
import type { RaceSim } from '../../shared/liveRace';
import { sim as realSim } from './sim';
import { serveStatic } from './static';

const HEARTBEAT_MS = 15_000;
/** A client this far behind (bytes) is cut off. It reconnects and starts again from the present. */
const MAX_BACKLOG = 1_000_000;

export interface ServerOptions {
  port: number;
  /** The built client. */
  clientDir: string;
  /** SQLite file, or ':memory:'. */
  dbPath: string;
  /** Runs races faster than real time, for tests and development. Default 1. */
  raceSpeed?: number;
  /** Another simulation, for tests. */
  sim?: RaceSim;
  /** Another file for the race threads to run, for tests. */
  raceWorker?: string;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const sim = options.sim ?? realSim;
  await sim.prepare(DEFAULT_TRACK);
  const db = new Database(options.dbPath);
  const races = new RaceStore(db);
  races.abandonUnfinished();
  const { raceSpeed = 1, raceWorker } = options;
  const rooms = new RoomRegistry({ store: new RoomStore(db), races, sim, raceSpeed, ...(raceWorker && { raceWorker }) });

  const http = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
      return;
    }
    void serveStatic(options.clientDir, req, res);
  });
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });

  // A laptop that goes to sleep never says goodbye, so ask now and then.
  const alive = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) socket.terminate();
      alive.delete(socket);
      socket.ping();
    }
  }, HEARTBEAT_MS);

  wss.on('connection', (socket) => {
    const session = new Session(rooms, (message) => {
      if (socket.bufferedAmount > MAX_BACKLOG) socket.terminate();
      else socket.send(JSON.stringify(message));
    });
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('error', () => socket.terminate());
    socket.on('message', (data, isBinary) => void session.receive(isBinary ? '' : String(data)));
    socket.on('close', () => session.close());
    session.send({ type: 'hello', protocol: PROTOCOL_VERSION });
  });

  await new Promise<void>((ready, fail) => {
    http.once('error', fail);
    http.listen(options.port, ready);
  });

  return {
    port: (http.address() as AddressInfo).port,
    close: async () => {
      clearInterval(heartbeat);
      rooms.stop();
      const closed = [...wss.clients].map((s) => new Promise((done) => s.once('close', done)));
      for (const socket of wss.clients) socket.terminate();
      await Promise.all(closed);
      wss.close();
      await new Promise((done) => http.close(done));
      db.close();
    },
  };
}
