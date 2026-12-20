import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { buildSw } from './scripts/sw.js';

// version.json next to the app: the in-app "Cek update" button compares it with the running version
const versionJson = () => ({
  name: 'version-json',
  generateBundle() {
    const src = readFileSync('src/screens/Settings.jsx', 'utf8');
    const version = (src.match(/export const VERSION = '([^']+)'/) || [])[1] || '0';
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, built: new Date().toISOString() }) });
  },
});

// sw.js with its own cache name per build and every app file precached (offline after the first visit)
const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  writeBundle(opts) {
    const dir = opts.dir;
    const files = [];
    const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); const st = statSync(p); if (st.isDirectory()) walk(p); else files.push({ name: p.slice(dir.length + 1).split('\\').join('/'), size: st.size, hash: createHash('md5').update(readFileSync(p)).digest('hex') }); } };
    walk(dir);
    const { source } = buildSw(readFileSync('src/sw.template.js', 'utf8'), files);
    writeFileSync(join(dir, 'sw.js'), source);
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), versionJson(), serviceWorker()],
  server: { port: 5173 },
});
