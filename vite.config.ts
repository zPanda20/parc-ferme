import { defineConfig } from 'vitest/config';

const serverPort = Number(process.env.PORT ?? 8787);

export default defineConfig({
  root: 'client',
  build: { outDir: '../dist/client', emptyOutDir: true },
  server: {
    host: true,
    proxy: { '/ws': { target: `ws://localhost:${serverPort}`, ws: true } },
  },
  test: { root: '.', include: ['tests/**/*.test.ts'] },
});
