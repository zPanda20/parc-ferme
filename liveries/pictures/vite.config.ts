import { defineConfig } from 'vite';

export default defineConfig({ assetsInclude: ['**/*.glb'], server: { port: 5175, fs: { allow: ['../..'] } } });
