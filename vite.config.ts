import { defineConfig } from 'vitest/config';

const serverPort = Number(process.env.PORT ?? 8787);

export default defineConfig({
  root: 'client',
  build: { outDir: '../dist/client', emptyOutDir: true },
  server: {
    host: true,
    proxy: { '/ws': { target: `ws://localhost:${serverPort}`, ws: true } },
  },
  // The first server in a test file works out the track's racing lines, which takes seconds.
  test: { root: '.', include: ['tests/**/*.test.ts'], hookTimeout: 60_000, testTimeout: 60_000 },
});
