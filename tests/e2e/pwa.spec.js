import { test, expect } from '@playwright/test';
import { baseState } from './helpers.js';

const PROD = 'http://localhost:5198/';
test.use({ serviceWorkers: 'allow' });

test('P2-13/14 offline after first load, data survives an update', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit on macOS has no service worker support');
  const st = baseState({ txns: [{ id: 't1', type: 'expense', amount: 25000, accountId: 'a1', categoryId: 'makan', note: 'Soto', date: '2026-12-01', createdAt: 1 }] });
  await page.goto(PROD);
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('celengan.v1', JSON.stringify(s)); }, st);
  await page.reload();
  await page.waitForSelector('.ldock-pill');
  const cache = await page.evaluate(async () => { await navigator.serviceWorker.ready; return (await caches.keys()).find((k) => /^celengan-[0-9a-f]{10}$/.test(k)); });
  expect(cache).toBeTruthy();
  // wait for the precache to finish, then go offline
  await expect.poll(() => page.evaluate(async (c) => (await (await caches.open(c)).keys()).length, cache), { timeout: 15000 }).toBeGreaterThan(5);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.ldock-pill')).toBeVisible();
  await expect(page.getByText('Soto').first()).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
  await context.setOffline(false);
  // "update": a new worker activates; the person's data is untouched
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await page.reload();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('celengan.v1')).txns.map((t) => t.note));
  expect(kept).toEqual(['Soto']);
});
