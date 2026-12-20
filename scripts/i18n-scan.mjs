// Lists visible Indonesian text left untranslated when the app runs in English.
import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, locale: 'en-US', serviceWorkers: 'block' });
await p.goto('http://localhost:5199/'); await p.evaluate(() => localStorage.clear()); await p.reload();
await p.getByRole('button', { name: /Coba demo/ }).click(); await p.waitForSelector('.ldock-pill');
await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('celengan.p.demo')); const s = JSON.parse(localStorage.getItem(k)); s.settings.lang = 'en'; localStorage.setItem(k, JSON.stringify(s)); });
await p.reload(); await p.waitForSelector('.ldock-pill'); await p.waitForTimeout(600);
const ID = /\b(dan|yang|untuk|dari|belum|sudah|tidak|ini|itu|ke|di|bulan|hari|tagihan|kartu|saldo|catat|tambah|pilih|semua|sisa|terpakai|anggaran|lagi|baru|aset|utang|pengeluaran|pemasukan|ketuk|geser|tarik|simpan|hapus|bayar|lunas|jatuh tempo|segera|uang|tiket|cari|lainnya|mengerti|keluar|masuk|transaksi)\b/i;
const seen = new Set();
const grab = async () => {
  const t = await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const s = n.nodeValue.trim(); if (s.length > 1 && n.parentElement?.offsetParent !== null) out.push(s); } document.querySelectorAll('[placeholder],[aria-label]').forEach((e) => { e.placeholder && out.push(e.placeholder); e.getAttribute('aria-label') && out.push(e.getAttribute('aria-label')); }); return out; });
  t.filter((s) => ID.test(s) && !/Rp|\d{3}/.test(s)).forEach((s) => seen.add(s));
};
const tab = async (i, sub) => { try { await p.locator('.ldock-btn').nth(i).click({ timeout: 4000 }); if (sub != null) await p.locator('.ldock-fan.show .gfan-row').nth(sub).click({ timeout: 4000 }); } catch { await p.keyboard.press('Escape'); } await p.waitForTimeout(600); await grab(); };
await grab();
await tab(1); await tab(3, 2); await tab(3, 1); await tab(3, 0); await tab(3, 3); await tab(4); await tab(0);
await p.locator('.ldock-btn.plus').click(); await p.waitForTimeout(600); await grab(); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.locator('.ldock-btn.plus').click({ button: 'right' }); await p.waitForTimeout(400); await grab(); await p.getByText(/Lainnya|More/).last().click().catch(() => {}); await p.waitForTimeout(300); await grab(); await p.keyboard.press('Escape'); await p.mouse.click(5, 5);
await p.locator('.icon-btn[aria-label^="Pengaturan"], .icon-btn[aria-label^="Settings"]').first().click(); await p.waitForTimeout(600); await grab();
console.log([...seen].join('\n'));
await b.close();
