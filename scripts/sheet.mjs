// Contact sheet of screenshots: node scripts/sheet.mjs <prefix> [out]
import { chromium } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
const [prefix, out = 'shots/_sheet.png', w = '230'] = process.argv.slice(2);
const files = readdirSync('shots').filter((f) => f.startsWith(prefix) && !f.includes('full') && f.endsWith('.png')).sort();
const html = `<body style="margin:0;background:#777;display:flex;flex-wrap:wrap;gap:6px;padding:6px;font:11px sans-serif">${files.map((f) => `<figure style="margin:0;width:${w}px"><img style="width:100%" src="data:image/png;base64,${readFileSync('shots/' + f).toString('base64')}"><figcaption>${f.replace(prefix, '')}</figcaption></figure>`).join('')}</body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: (+w + 6) * 6 + 6, height: 400 } });
await p.setContent(html); await p.screenshot({ path: out, fullPage: true }); await b.close();
