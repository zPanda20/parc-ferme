import { defineConfig } from 'vite';

export default defineConfig({ assetsInclude: ['**/*.glb'], server: { port: 5175, strictPort: true, fs: { allow: ['../..'] } } });
