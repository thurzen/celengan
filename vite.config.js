import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// version.json next to the app: the in-app "Cek update" button compares it with the running version
const versionJson = () => ({
  name: 'version-json',
  generateBundle() {
    const src = readFileSync('src/screens/Settings.jsx', 'utf8');
    const version = (src.match(/export const VERSION = '([^']+)'/) || [])[1] || '0';
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, built: new Date().toISOString() }) });
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), versionJson()],
  server: { port: 5173 },
});
