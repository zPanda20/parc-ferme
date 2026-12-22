/** The HTTP and WebSocket server. `startServer` is also what the tests run. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROTOCOL_VERSION, type ServerMessage } from '../../shared/protocol';
import { serveStatic } from './static';

export interface ServerOptions {
  port: number;
  /** The built client. */
  clientDir: string;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const http = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
      return;
    }
    void serveStatic(options.clientDir, req, res);
  });
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (socket: WebSocket) => {
    const send = (message: ServerMessage) => socket.send(JSON.stringify(message));
    socket.on('error', () => socket.terminate());
    send({ type: 'hello', protocol: PROTOCOL_VERSION });
  });

  await new Promise<void>((ready, fail) => {
    http.once('error', fail);
    http.listen(options.port, ready);
  });

  return {
    port: (http.address() as AddressInfo).port,
    close: () =>
      new Promise((done) => {
        for (const socket of wss.clients) socket.terminate();
        wss.close();
        http.close(() => done());
      }),
  };
}
