import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startServer, type RunningServer } from '../server/src/app';
import { PROTOCOL_VERSION } from '../shared/protocol';

let server: RunningServer;
let base: string;

beforeAll(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'parc-ferme-'));
  await mkdir(join(dir, 'client'));
  await writeFile(join(dir, 'client/index.html'), 'the page');
  await writeFile(join(dir, 'secret.txt'), 'secret');
  server = await startServer({ port: 0, clientDir: join(dir, 'client'), dbPath: ':memory:' });
  base = `http://localhost:${server.port}`;
});
afterAll(() => server.close());

test('serves the client and nothing outside its folder', async () => {
  expect(await (await fetch(`${base}/`)).text()).toBe('the page');
  expect((await fetch(`${base}/health`)).status).toBe(200);
  for (const path of ['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/missing.js', '/%00'])
    expect((await fetch(base + path)).status, path).toBe(404);
  expect((await fetch(`${base}/%zz`)).status).toBe(400);
});

test('says hello on connect', async () => {
  const socket = new WebSocket(`ws://localhost:${server.port}/ws`);
  const first = await new Promise<string>((done) => (socket.onmessage = (e) => done(String(e.data))));
  expect(JSON.parse(first)).toEqual({ type: 'hello', protocol: PROTOCOL_VERSION });
  socket.close();
});
