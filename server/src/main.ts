import { resolve } from 'node:path';
import { startServer } from './app';

const server = await startServer({
  port: Number(process.env.PORT ?? 8787),
  clientDir: resolve(import.meta.dirname, '../../dist/client'),
  dbPath: process.env.DB_PATH ?? resolve(import.meta.dirname, '../../var/parc-ferme.sqlite'),
  raceSpeed: Number(process.env.RACE_SPEED ?? 1),
});
console.log(`Parc Fermé server on http://localhost:${server.port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void server.close().then(() => process.exit(0)));
}
