// Audit each main screen: touch targets < 44 px, text < 12 px, contrast < 4.5:1. node scripts/a11y.mjs [theme]
import { chromium } from '@playwright/test';
const theme = process.argv[2] || 'dark';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await p.goto('http://localhost:5199/'); await p.evaluate(() => localStorage.clear()); await p.reload();
await p.getByRole('button', { name: /Coba demo/ }).click(); await p.waitForSelector('.ldock-pill');
await p.evaluate((t) => { const k = Object.keys(localStorage).find((x) => x.startsWith('celengan.p.demo')); const s = JSON.parse(localStorage.getItem(k)); s.settings.theme = t; s.settings.hints = { 'cards-open': 1, 'plus-hold': 1 }; localStorage.setItem(k, JSON.stringify(s)); }, theme);
await p.reload(); await p.waitForSelector('.ldock-pill'); await p.waitForTimeout(800);
const audit = () => p.evaluate(() => {
  const rgb = (c) => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 0]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { let acc = null; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const c = rgb(cs.backgroundColor); if ((c[3] ?? 1) > 0.9) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert],[aria-hidden="true"]'); };
  const small = [], tiny = [], low = [];
  for (const e of document.querySelectorAll('button, a, [role=button], input, select, [role=switch], [role=radio]')) {
    if (!vis(e) || e.closest('.keypad')) continue;
    const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after');
    // an invisible ::after hit area counts (inset: -6px makes a 34 px button a 46 px target)
    const grow = a.content !== 'none' && a.position === 'absolute' ? [-parseFloat(a.left) || 0, -parseFloat(a.top) || 0] : [0, 0];
    if (r.width + 2 * grow[0] < 43.5 || r.height + 2 * grow[1] < 43.5) small.push(`${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)} .${e.className.toString().split(' ')[0]}`);
  }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.nodeValue.trim(), el = n.parentElement;
    if (!t || !el || !vis(el)) continue;
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
    if (fs < 11.9) tiny.push(`${t.slice(0, 24)} ${fs}px .${el.className.toString().split(' ')[0]}`);
    const bg = bgOf(el); if (!bg) continue;
    const fg = rgb(cs.color), a = fg[3] ?? 1; const op = parseFloat(cs.opacity) || 1;
    const mix = fg.slice(0, 3).map((v, i) => v * a * op + bg[i] * (1 - a * op));
    const L1 = lum(mix), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const large = fs >= 24 || (fs >= 18.5 && +cs.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5) && !/^\p{Extended_Pictographic}/u.test(t)) low.push(`${t.slice(0, 24)} ${ratio.toFixed(2)} ${el.closest('[class]')?.className.toString().slice(0, 40)} > ${el.parentElement?.closest('[class]')?.className.toString().slice(0, 30)} ${cs.color} on ${bg}`);
  }
  return { small, tiny, low };
});
const all = { small: new Set(), tiny: new Set(), low: new Set() };
const add = async (name) => { const r = await audit(); for (const k of Object.keys(all)) r[k].forEach((x) => all[k].add(name + ': ' + x)); };
const tab = async (i, sub) => { try { await p.locator('.ldock-btn').nth(i).click({ timeout: 3000 }); if (sub != null) await p.locator('.ldock-fan.show .gfan-row').nth(sub).click({ timeout: 3000 }); } catch {} await p.waitForTimeout(700); };
await add('home');
await tab(1); await add('cards'); await tab(3, 0); await add('t3-0'); await tab(3, 1); await add('t3-1'); await tab(3, 2); await add('t3-2'); await tab(4); await add('passes'); await tab(0);
await p.locator('.ldock-btn.plus').click(); await p.waitForTimeout(700); await add('add');
for (const k of Object.keys(all)) console.log(`\n## ${k} (${all[k].size})\n` + [...all[k]].slice(0, 60).join('\n'));
await b.close();
