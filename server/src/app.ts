/** The HTTP and WebSocket server. `startServer` is also what the tests run. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol';
import { Database } from './db/database';
import { RoomStore } from './db/roomStore';
import { Session } from './net/session';
import { RoomRegistry } from './rooms/registry';
import { serveStatic } from './static';

const HEARTBEAT_MS = 15_000;

export interface ServerOptions {
  port: number;
  /** The built client. */
  clientDir: string;
  /** SQLite file, or ':memory:'. */
  dbPath: string;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const db = new Database(options.dbPath);
  const rooms = new RoomRegistry(new RoomStore(db));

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
    const session = new Session(rooms, (message) => socket.send(JSON.stringify(message)));
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('error', () => socket.terminate());
    socket.on('message', (data, isBinary) => session.receive(isBinary ? '' : String(data)));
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
      const closed = [...wss.clients].map((s) => new Promise((done) => s.once('close', done)));
      for (const socket of wss.clients) socket.terminate();
      await Promise.all(closed);
      wss.close();
      await new Promise((done) => http.close(done));
      db.close();
    },
  };
}
