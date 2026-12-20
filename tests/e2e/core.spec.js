import { test, expect } from '@playwright/test';
import { open, baseState, stored, touchDrag } from './helpers.js';

const plus = (page) => page.locator('.ldock-btn.plus');
const key = (page, k) => page.locator('.keypad .key', { hasText: new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first();

test('P0-1 $12.50 stays 12.50 after open and save', async ({ page }) => {
  const st = baseState({ txns: [{ id: 't1', type: 'expense', amount: 12.5, accountId: 'a2', categoryId: 'makan', note: 'Kopi', date: '2026-12-01', createdAt: 1 }] });
  await open(page, st);
  // open the transaction from the home list
  await page.locator('.txn-row, .swipe-row').filter({ hasText: 'Kopi' }).first().click();
  await expect(page.locator('.add-amount .num')).toHaveText(/12,50/);
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect.poll(async () => (await stored(page)).txns[0].amount).toBe(12.5);
});

test('P0-1 typing a decimal amount in USD', async ({ page }) => {
  await open(page);
  await plus(page).click();
  await page.getByRole('radio', { name: /Wise USD/ }).click();
  for (const k of ['1', '2', ',', '5']) await page.getByRole('button', { name: k === ',' ? 'Koma' : k, exact: true }).click();
  await page.locator('.cat-pill').first().click();
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect.poll(async () => (await stored(page)).txns[0]?.amount).toBe(12.5);
});

test('P0-2 full storage: no fake success, clear error with a way out', async ({ page }) => {
  await open(page);
  await plus(page).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.locator('.cat-pill').first().click();
  // the phone is now full: every write fails
  await page.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }; });
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Penyimpanan HP penuh' })).toBeVisible();
  await expect(page.locator('.toast', { hasText: 'Tercatat' })).toHaveCount(0);
  await expect(page.locator('.add')).toBeVisible(); // the sheet stays open with the input intact
  await page.evaluate(() => { Storage.prototype.setItem = window.__o; });
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect.poll(async () => (await stored(page)).txns.length).toBe(1);
});

test('P0-3 draft survives closing the add sheet', async ({ page }) => {
  await open(page);
  await plus(page).click();
  for (const k of ['4', '2']) await page.getByRole('button', { name: k, exact: true }).click();
  await page.locator('.note-in').fill('Parkir');
  await page.keyboard.press('Escape');
  await expect(page.locator('.add')).toHaveCount(0);
  await plus(page).click();
  await expect(page.locator('.add-amount .num')).toHaveText('42');
  await expect(page.locator('.note-in')).toHaveValue('Parkir');
});

test('P0-4 delete is immediate and Urungkan brings it back', async ({ page }) => {
  const st = baseState({ bills: [{ id: 'b1', name: 'Netflix', amount: 54000, day: 5, repeat: 'monthly', categoryId: 'hiburan', currency: 'IDR' }],
    txns: [{ id: 't1', type: 'expense', amount: 9000, accountId: 'a1', categoryId: 'makan', note: 'Roti', date: '2026-12-01', createdAt: 1 }] });
  await open(page, st);
  await page.locator('.txn-row, .swipe-row').filter({ hasText: 'Roti' }).first().click();
  await page.getByRole('button', { name: 'Hapus transaksi' }).click();
  await expect.poll(async () => (await stored(page)).txns.length).toBe(0);
  await page.getByRole('button', { name: 'Urungkan' }).click();
  await expect.poll(async () => (await stored(page)).txns.length).toBe(1);
});

test('P0-5 huge negative money is never clipped', async ({ page }) => {
  const st = baseState({ accounts: [{ id: 'a1', name: 'Kartu kredit dengan nama sangat panjang', institution: 'BCA', type: 'credit', design: 'kertas', opening: -12343306401, currency: 'IDR', createdAt: 1, limit: 1 }] });
  await open(page, st);
  const clipped = await page.$$eval('.money', (els) => els.filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(clipped).toEqual([]);
  // nothing sticks out of the screen either
  const wide = await page.$$eval('.money', (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent));
  expect(wide).toEqual([]);
});

test('P1-6 sheet follows a real touch drag and dismisses', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch events are Chromium only; WebKit covered by the mouse test');
  await open(page);
  await plus(page).click();
  const sheet = page.locator('.sheet');
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(500);
  const box = await sheet.boundingBox();
  // small drag: follows the finger, then springs back
  await touchDrag(page, [box.x + box.width / 2, box.y + 12], [box.x + box.width / 2, box.y + 92], { steps: 10, hold: 120 });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(700);
  expect((await sheet.boundingBox()).y).toBeLessThan(box.y + 4);
  // long drag: dismisses
  await touchDrag(page, [box.x + box.width / 2, box.y + 12], [box.x + box.width / 2, box.y + box.height * 0.7], { steps: 14 });
  await expect(page.locator('.add')).toHaveCount(0, { timeout: 2000 });
});

test('P1-6 sheet drag with mouse/pen (WebKit + Chromium)', async ({ page }) => {
  await open(page);
  await plus(page).click();
  const sheet = page.locator('.sheet');
  await page.waitForTimeout(500);
  const box = await sheet.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.75, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('.add')).toHaveCount(0, { timeout: 2000 });
});

test('P1-7 + opens add directly; long-press opens the short menu', async ({ page }) => {
  await open(page);
  await plus(page).click();
  await expect(page.locator('.add')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.add')).toHaveCount(0);
  await plus(page).click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Tambah' });
  await expect(menu).toBeVisible();
  expect(await menu.getByRole('menuitem').count()).toBeLessThanOrEqual(7);
  await menu.getByRole('button', { name: 'Lainnya' }).click();
  await expect(menu.getByRole('menuitem', { name: 'Catatan bensin' })).toBeVisible();
});

test('P1-9 save button visible at every size', async ({ page }) => {
  await open(page);
  await plus(page).click();
  await page.waitForTimeout(500);
  const save = page.getByRole('button', { name: 'Simpan', exact: true });
  const b = await save.boundingBox();
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize().height);
});

test('P1-10 no category: inline prompt, nothing saved as Lainnya', async ({ page }) => {
  await open(page);
  await plus(page).click();
  await page.getByRole('button', { name: '7', exact: true }).click();
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.locator('.cat-need')).toContainText('Pilih kategori');
  expect((await stored(page)).txns.length).toBe(0);
});

test('P4-22 a sheet springing back can be caught and thrown away', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch');
  await open(page);
  await plus(page).click();
  const sheet = page.locator('.sheet');
  await page.waitForTimeout(500);
  const b = await sheet.boundingBox();
  const x = b.x + b.width / 2;
  await touchDrag(page, [x, b.y + 12], [x, b.y + 150], { steps: 8, hold: 0, ms: 12 });
  // mid-flight on its way back: grab it where it is now and pull it down
  const mid = await sheet.boundingBox();
  expect(mid.y).toBeGreaterThan(b.y + 10);
  await touchDrag(page, [x, mid.y + 12], [x, mid.y + b.height * 0.6], { steps: 10 });
  await expect(page.locator('.add')).toHaveCount(0, { timeout: 2000 });
});

test('P4-23 calendar month follows the finger', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch');
  await open(page, baseState({ bills: [{ id: 'b1', name: 'Netflix', amount: 54000, day: 5, repeat: 'monthly', categoryId: 'hiburan', currency: 'IDR' }] }));
  await page.locator('.ldock-btn', { has: page.locator('.ldock-label:text-is("Uang")') }).click();
  await page.locator('.gfan-row', { hasText: 'Tagihan' }).click();
  await page.getByRole('button', { name: 'Tampilan kalender' }).click();
  const title = page.locator('.cal-title');
  const before = await title.textContent();
  const g = await page.locator('.cal-month').boundingBox();
  const c = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(g.x + g.width * 0.8, g.y + 40) });
  for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(g.x + g.width * 0.8 - i * 12, g.y + 40) });
  const tf = await page.locator('.cal-month').evaluate((e) => e.style.transform);
  expect(tf).toMatch(/translateX\(-\d+/); // tracking 1:1 while the finger is down
  for (let i = 7; i <= 16; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(g.x + g.width * 0.8 - i * 16, g.y + 40) });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(title).not.toHaveText(before);
});
