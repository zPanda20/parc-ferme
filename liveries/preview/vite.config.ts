import { defineConfig } from 'vite';

/** `npm run liveries`. Built on its own (`npx vite build liveries/preview`) it is one page that works anywhere. */
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  server: { port: 5174, fs: { allow: ['../..'] } },
  build: { outDir: '../../dist/liveries', emptyOutDir: true, assetsInlineLimit: 8_000_000 },
});
