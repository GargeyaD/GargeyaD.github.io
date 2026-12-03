import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';

const demo = process.env.PSE_DEMO === '1';
export default defineConfig({
  root: 'editor',
  base: './',
  plugins: [react(), ...(demo ? [viteSingleFile()] : [])],
  define: { __DEMO__: JSON.stringify(demo) },
  resolve: { alias: { '@runtime': path.resolve('runtime'), '@shared': path.resolve('shared'), '@content': path.resolve('content') } },
  server: { port: 5173, fs: { allow: ['..'] }, proxy: { '/api': 'http://localhost:4000', '/preview': 'http://localhost:4000', '/built': 'http://localhost:4000' } },
  build: { outDir: demo ? 'dist-demo' : 'dist', assetsDir: 'app', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
