import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import path from 'node:path';
import { publicSnapshot, legacyFile } from './tooling/public-snapshot.ts';

function snapshotPlugin(mode: string): Plugin {
  return {
    name: 'journal-public-preview',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname !== '/journal-public.json' && !pathname.startsWith('/legacy-public/')) return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.end(); return; }
        try {
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (pathname === '/journal-public.json') {
            const data = await publicSnapshot('http://127.0.0.1:5173/legacy-public/');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(data));
          } else {
            const asset = await legacyFile(pathname.slice('/legacy-public/'.length));
            const ext = path.extname(asset.file).toLowerCase();
            res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.m4a': 'audio/mp4' } as Record<string, string>)[ext] || 'application/octet-stream');
            res.end(req.method === 'HEAD' ? undefined : asset.body);
          }
        } catch {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: '公开快照尚未准备好或资源不可用。' }));
        }
      });
    },
    async generateBundle() {
      if (mode === 'local-api') throw new Error('Local API mode is development-only; build the public preview instead.');
      const base = 'https://public.invalid/';
      const snapshot = await publicSnapshot(base);
      for (const entry of snapshot.entries) {
        for (const key of ['image', 'audio'] as const) {
          if (!entry[key].startsWith(base)) continue;
          const relative = entry[key].slice(base.length);
          if (key === 'image') {
            const asset = await legacyFile(relative);
            this.emitFile({ type: 'asset', fileName: relative, source: asset.body });
          }
          // Audio is not played in this slice; do not copy unused multi-megabyte tracks.
          entry[key] = key === 'image' ? relative : '';
        }
      }
      this.emitFile({ type: 'asset', fileName: 'journal-public.json', source: JSON.stringify(snapshot) });
    },
  };
}
export default defineConfig(({ mode }) => ({
  plugins: [react(), snapshotPlugin(mode)],
  base: './',
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    fs: { strict: true, allow: [import.meta.dirname] },
    proxy: mode === 'local-api' ? {
      '/api': {
        target: 'http://127.0.0.1:18271', changeOrigin: true,
        bypass(req, res) {
          if (req.method !== 'GET' || req.url?.split('?')[0] !== '/api/state') {
            if (res) { res.statusCode = 403; res.end('React migration preview is read-only.'); } return false;
          }
        },
      },
    } : undefined,
  },
  build: { outDir: 'dist', emptyOutDir: false, sourcemap: false },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], exclude: ['node_modules/**', 'dist/**'] },
}));
