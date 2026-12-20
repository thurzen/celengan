import { defineConfig } from '@playwright/test';
const sizes = [[320, 640], [360, 800], [390, 844], [412, 915]];
const only = process.env.SIZES ? sizes.filter(([w]) => process.env.SIZES.split(',').includes(String(w))) : [[390, 844]];
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5199', locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block', actionTimeout: 8000 },
  webServer: [
    { command: 'node node_modules/vite/bin/vite.js --port 5199 --strictPort', port: 5199, reuseExistingServer: true, timeout: 60000 },
    // the production build, for service worker / offline / update tests (run `vite build` first)
    { command: 'node node_modules/vite/bin/vite.js preview --port 5198 --strictPort', port: 5198, reuseExistingServer: true, timeout: 60000 },
  ],
  projects: only.flatMap(([w, h]) => [
    { name: `chromium-${w}`, use: { browserName: 'chromium', viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: `webkit-${w}`, use: { browserName: 'webkit', viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
  ]),
});
