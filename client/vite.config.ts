import { defineConfig, Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NET } from '../shared/config/net';

const root = fileURLToPath(new URL('.', import.meta.url));

/** Lists optional assets (car .glb models, music .mp3) so the client never requests missing files. */
function nitroAssets(): Plugin {
  const id = 'virtual:nitro-assets';
  const list = (dir: string, ext: string): string[] => {
    const d = join(root, 'public', dir);
    return existsSync(d) ? readdirSync(d).filter((f) => f.toLowerCase().endsWith(ext)).sort() : [];
  };
  return {
    name: 'nitro-assets',
    resolveId: (s) => (s === id ? '\0' + id : null),
    load: (s) => (s === '\0' + id
      ? `export const carModels = ${JSON.stringify(list('models/cars', '.glb'))};\nexport const music = ${JSON.stringify(list('music', '.mp3'))};`
      : null),
  };
}

export default defineConfig({
  root,
  plugins: [nitroAssets()],
  define: { __BUILD_ID__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') },
  publicDir: 'public',
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    fs: { allow: ['..'] },
    proxy: {
      '/api': { target: `http://localhost:${NET.serverPort}`, changeOrigin: true },
    },
  },
  preview: { port: 4173 },
  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
    chunkSizeWarningLimit: 5000,
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: (id: string) => {
          if (id.includes('rapier3d')) return 'rapier';
          if (id.includes('node_modules/three') || id.includes('postprocessing')) return 'three';
          if (id.includes('node_modules')) return 'vendor';
          return undefined;
        },
      },
    },
  },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
});
