import { test, expect } from '@playwright/test';
import { baseState } from './helpers.js';

// 5,000 transactions, CPU slowed 4x: no main-thread task over 150 ms while using the app
test('perf: 5000 transactions at 4x CPU throttle', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling is Chromium only');
  test.setTimeout(120000);
  const cats = ['makan', 'belanja', 'transport', 'tagihan', 'hiburan', 'kesehatan'];
  const txns = Array.from({ length: 5000 }, (_, i) => {
    const d = new Date(Date.now() - (i % 400) * 864e5);
    return { id: 't' + i, type: i % 9 ? 'expense' : 'income', amount: 5000 + ((i * 7919) % 500) * 1000, accountId: i % 2 ? 'a1' : 'a2', categoryId: i % 9 ? cats[i % 6] : 'gaji', note: ['Kopi', 'Bensin', 'Makan siang', 'Parkir', 'Listrik', 'Grab'][i % 6] + ' ' + (i % 50), date: d.toISOString().slice(0, 10), createdAt: i };
  });
  const st = baseState({ txns });
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('celengan.v1', JSON.stringify(s)); } }, [st]);
  await page.goto('/'); await page.waitForSelector('.ldock-pill'); await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([e.duration, performance.now()]))).observe({ type: 'longtask', buffered: false }); });
  const mark = (n) => page.evaluate((n) => window.__long.push(['--' + n]), n);
  await mark('add'); await page.locator('.ldock-btn.plus').click(); await page.waitForTimeout(800);
  for (const k of ['1', '2', '5']) { await page.getByRole('button', { name: k, exact: true }).click(); await page.waitForTimeout(60); }
  await page.locator('.cat-pill').first().click();
  await mark('save'); await page.getByRole('button', { name: 'Simpan', exact: true }).click(); await page.waitForTimeout(900);
  await mark('cards'); await page.locator('.ldock-btn').nth(1).click(); await page.waitForTimeout(900);
  await mark('stats'); await page.locator('.ldock-btn').nth(3).click(); await page.locator('.ldock-fan.show .gfan-row', { hasText: 'Pengeluaran' }).click(); await page.waitForTimeout(1200);
  await mark('home'); await page.locator('.ldock-btn').nth(0).click(); await page.waitForTimeout(900);
  await mark('all'); await page.getByRole('button', { name: 'Semua' }).last().click(); await page.waitForTimeout(1200);
  await mark('search'); await page.locator('.page .search input').fill('kopi'); await page.waitForTimeout(1200);
  const long = await page.evaluate(() => window.__long);
  console.log(JSON.stringify(long.map((x) => (typeof x[0] === 'string' ? x[0] : Math.round(x[0])))));
  const worst = Math.max(0, ...long.filter((x) => typeof x[0] === 'number').map((x) => x[0]));
  expect(worst).toBeLessThanOrEqual(150);
});
