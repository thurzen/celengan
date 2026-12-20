// iOS has no manifest splash: it needs one apple-touch-startup-image per screen size.
// Renders the logo on the app background with Playwright and writes public/splash/*.png,
// plus the 180 px apple-touch-icon (full-bleed, iOS rounds the corners itself).
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

// [css width, css height, pixel ratio]
export const SCREENS = [[320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [440, 956, 3]];
const svg = readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch();
const shot = async (w, h, dpr, html, path) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.setContent(html);
  await p.screenshot({ path });
  await p.close();
};
for (const [w, h, d] of SCREENS) {
  await shot(w, h, d, `<body style="margin:0;background:#000;display:grid;place-items:center;height:100vh"><div style="width:96px;height:96px;border-radius:22px;overflow:hidden">${svg.replace('<svg', '<svg width="96" height="96"')}</div></body>`, `public/splash/${w * d}x${h * d}.png`);
}
await shot(180, 180, 1, `<body style="margin:0;background:#111216">${svg.replace('<svg', '<svg width="180" height="180"').replace(/rx="[^"]+"/, 'rx="0"')}</body>`, 'public/apple-touch-icon.png');
await b.close();
const links = SCREENS.map(([w, h, d]) => `    <link rel="apple-touch-startup-image" href="./splash/${w * d}x${h * d}.png" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)" />`).join('\n');
writeFileSync('scripts/splash-links.html', links + '\n');
