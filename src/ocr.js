// Free, on-device receipt reading ("Standar"): Tesseract OCR in the browser + rules for Indonesian receipts.
// Nothing leaves the phone except the one-time download of the OCR engine and language data.
import { parseAmount, guessCategory, todayStr } from './lib.js';
import { ruleFor } from './manage.jsx';
import { parseFuel } from './fuel.js';
import { cropPaper } from './paper.js';

let workerP = null, report = null;
export const warm = () => worker().catch(() => {});
async function worker(onProgress) {
  report = onProgress;
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import('tesseract.js');
      const w = await createWorker(['ind', 'eng'], 1, {
        logger: (m) => report?.(m),
      });
      // receipts are one column of short lines: PSM 4 reads them line by line, keeping the price beside its item
      await w.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1', user_defined_dpi: '300' });
      return w;
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

// paper only, grey, contrast stretched between the 2nd and 98th percentile (one shadow or glare spot no longer flattens it)
async function prepare(dataUrl, crop = true) {
  const paper = crop ? await cropPaper(dataUrl, { width: 1500, maxSide: 5000, type: 'image/png' }) : dataUrl;
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height);
      const px = d.data, hist = new Uint32Array(256), n = px.length / 4;
      for (let i = 0; i < px.length; i += 4) { const v = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]); px[i] = v; hist[v]++; }
      const at = (q) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * q) return v; } return 255; };
      const lo = at(0.02), hi = Math.max(lo + 1, at(0.98));
      for (let i = 0; i < px.length; i += 4) {
        const t = Math.min(1, Math.max(0, (px[i] - lo) / (hi - lo)));
        const v = Math.round(255 * Math.pow(t, 1.25)); // a little gamma darkens faded thermal print
        px[i] = px[i + 1] = px[i + 2] = v;
      }
      g.putImageData(d, 0, 0);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => res(paper);
    img.src = paper;
  });
}

// ---------- receipt text → fields ----------
// OCR misreads inside numbers: O→0, l/I/|→1, S→5, B→8; "25.000,-" and "25 000" are amounts too
const fixOnce = (t) => t.replace(/(?<=[\d.,])[oO](?=[\d.,oO]|$)|(?<=^|\s)[oO](?=[.,]\d)/g, '0').replace(/(?<=\d)[lI|](?=[\d.,])|(?<=[.,])[lI|](?=\d)/g, '1').replace(/(?<=\d[.,]?)S(?=\d)/g, '5').replace(/(?<=\d)B(?=\d)/g, '8');
// repeat until stable: "22.4OO" needs two passes, one per O
const fixDigits = (t) => { let prev; do { prev = t; t = fixOnce(t); } while (t !== prev); return t; };
// label words OCR breaks the same way: "Tota1", "T0TAL", "Kemba1i", "Tunal"
const fixWords = (l) => l.replace(/\bt[o0]ta[l1i|]\b/gi, 'TOTAL').replace(/\bkemba[l1i|]i(an)?\b/gi, 'KEMBALI').replace(/\btuna[l1i|]\b/gi, 'TUNAI').replace(/\bsub\s*-?\s*t[o0]ta[l1i|]\b/gi, 'SUBTOTAL');
const AMOUNT = /(?:rp\.?\s*)?(-?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|-?\d{1,3}(?: \d{3})+|-?\d{3,9}(?:[.,]\d{1,2})?)\s*(?:,-|\.-|-)?\s*$/i;
const SKIP_ITEM = /(service|\bsvc\b|pb\s*1\b|sub\s*total|total|tunai|cash|kembali|change|ppn|pajak|tax|diskon|disc|hemat|potongan|bayar|debit|kredit|credit|qris|gopay|ovo|dana|shopeepay|kartu|card|saldo|point|poin|member|npwp|telp|tel\.|kasir|struk|no\.|terima kasih|thank|rounding|pembulatan|donasi|harga\s*jual|jumlah|tanggal|date|jam|waktu|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}:\d{2})/i;
const MONTHS_ID = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };

const amountOf = (line) => {
  const m = fixDigits(line).match(AMOUNT);
  if (!m) return 0;
  const v = parseAmount(m[1].replace(/^-/, '').replace(/ /g, '.'));
  return v >= 100 && v < 1e9 ? v : 0; // ignore tiny numbers (qty, codes)
};
// amount on the first line matching `re`, or on the line right after it
const labeled = (lines, re, bad) => {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!re.test(lines[i]) || (bad && bad.test(lines[i]))) continue;
    const v = amountOf(lines[i]) || amountOf(lines[i + 1] || '');
    if (v) return v;
  }
  return 0;
};
const near = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(1, b * 0.002);

// The total, checked against everything else on the receipt. Returns { total, sure }.
function findTotal(lines) {
  const strong = /(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|total\s*harga|amount\s*due|net\s*total|total\s*akhir|total\s*rp)/i;
  const weak = /\b(total|jumlah|tagihan|amount|ttl)\b/i;
  const bad = /(sub\s*-?\s*total|total\s*item|total\s*qty|total\s*disc|total\s*hemat|total\s*diskon|item\(s\)|total\s*point|total\s*poin)/i;
  const cash = labeled(lines, /\b(tunai|cash|dibayar|bayar|paid|debit|kredit|credit|qris|edc)\b/i, /(total\s*bayar|jumlah\s*bayar|kembali)/i);
  const change = labeled(lines, /\b(kembali(an)?|change)\b/i);
  const sub = labeled(lines, /sub\s*-?\s*total/i);
  const tax = lines.filter((l) => /\b(ppn|pajak|tax|pb\s*1|service|svc)\b/i.test(l) && !/(dpp|termasuk|incl)/i.test(l)).map(amountOf).reduce((a, b) => a + b, 0);
  const disc = labeled(lines, /\b(diskon|disc(ount)?|potongan|hemat|promo|voucher)\b/i);

  const cands = [];
  const s1 = labeled(lines, strong, bad); if (s1) cands.push({ v: s1, w: 3 });
  const s2 = labeled(lines, weak, bad); if (s2) cands.push({ v: s2, w: 2 });
  if (cash && change && cash > change) cands.push({ v: cash - change, w: 2 });
  if (sub) cands.push({ v: sub + tax - disc, w: 1 }, { v: sub + tax, w: 0.5 }, { v: sub, w: 0.5 });
  // every candidate earns points for each other number on the receipt that agrees with it
  const score = (v) => cands.reduce((acc, c) => acc + (near(c.v, v) ? c.w : 0), 0) + (cash && change && near(cash - change, v) ? 2 : 0) + (cash && !change && near(cash, v) ? 1 : 0);
  let best = null;
  for (const c of cands) { const sc = score(c.v); if (!best || sc > best.sc) best = { v: c.v, sc }; }
  if (best) return { total: best.v, sure: best.sc >= 4 };
  // nothing labelled: the largest amount that is not cash handed over or change
  const vals = lines.filter((l) => !/(tunai|cash|kembali|change|bayar|npwp|telp|no\.)/i.test(l)).map(amountOf).filter(Boolean);
  return { total: vals.length ? Math.max(...vals) : 0, sure: false };
}

function findDate(text) {
  const t = fixDigits(text);
  const ok = (y, mo, d) => {
    y = Number(String(y).length === 2 ? '20' + y : y);
    const now = new Date(), dt = new Date(y, mo - 1, d);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2015 || dt > new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) return '';
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  let m;
  for (m of t.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) { const r = ok(m[1], +m[2], +m[3]); if (r) return r; }
  for (m of t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g)) { const r = ok(m[3], +m[2], +m[1]); if (r) return r; } // Indonesian receipts are day first
  for (m of t.matchAll(/\b(\d{1,2})[\s\-/.]*([a-z]{3})[a-z]*\.?[\s\-/.]*(20\d{2}|\d{2})\b/gi)) { const mo = MONTHS_ID[m[2].toLowerCase()]; const r = mo && ok(m[3], mo, +m[1]); if (r) return r; }
  return '';
}

// chains printed in many styles; matched loosely so "INDOMARET POINT" or "lndomaret" still land
const CHAINS = ['Indomaret', 'Alfamart', 'Alfamidi', 'Lawson', 'FamilyMart', 'Circle K', 'Superindo', 'Hypermart', 'Transmart', 'Carrefour', 'Lotte Mart', 'Giant', 'Hero', 'Ranch Market', 'Farmers Market', 'Grand Lucky', 'Hari Hari', 'Guardian', 'Watsons', 'Century', 'Kimia Farma', 'Apotek K-24', 'Starbucks', 'KFC', "McDonald's", 'Burger King', 'Pizza Hut', 'Domino', 'Richeese', 'HokBen', 'Solaria', 'Janji Jiwa', 'Kopi Kenangan', 'Fore Coffee', 'Point Coffee', 'Chatime', 'Mixue', 'J.CO', 'Breadtalk', 'Roti O', 'Gramedia', 'Ace Hardware', 'Informa', 'IKEA', 'Uniqlo', 'H&M', 'Miniso', 'Daiso', 'Pertamina', 'Shell', 'Vivo', 'BP'];
const squash = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[l1|]/g, 'i').replace(/0/g, 'o');

function findMerchant(lines) {
  const head = lines.slice(0, 10).map(squash).join(' ');
  const chain = CHAINS.find((c) => squash(c).length >= 3 && head.includes(squash(c)));
  if (chain) return chain;
  for (const l of lines.slice(0, 6)) {
    const letters = (l.match(/[a-z]/gi) || []).length;
    if (letters >= 3 && letters / l.length > 0.5 && !/(struk|receipt|invoice|nota|selamat|welcome|jl\.|jalan|telp|npwp|kasir|cashier|tanggal|date)/i.test(l)) {
      return l.replace(/[^\w&'.\- ]/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 40);
    }
  }
  return '';
}

function findPayment(text, accounts) {
  const t = text.toUpperCase();
  const last4 = (t.match(/(?:[*X#%•.·]{2,})\s?(\d{4})\b/) || [])[1]; // OCR often turns * into % or .
  const wallets = ['GOPAY', 'OVO', 'DANA', 'SHOPEEPAY', 'LINKAJA'];
  const banks = ['BCA', 'MANDIRI', 'BNI', 'BRI', 'CIMB', 'PERMATA', 'DANAMON', 'OCBC', 'BSI', 'JAGO', 'SEABANK', 'JENIUS', 'BLU', 'MEGA', 'BTN', 'UOB', 'DBS', 'HSBC', 'CITI'];
  const wallet = wallets.find((w) => t.includes(w));
  const bank = banks.find((b) => new RegExp('\\b' + b + '\\b').test(t));
  const method = wallet ? 'ewallet' : /QRIS/.test(t) ? 'qris' : /KREDIT|CREDIT/.test(t) ? 'credit' : /DEBIT|EDC/.test(t) ? 'debit' : /TUNAI|CASH|KEMBALI/.test(t) ? 'cash' : 'unknown';
  const hint = [wallet || bank, last4 && '****' + last4].filter(Boolean).join(' ');
  let acc = null;
  if (last4) acc = accounts.find((a) => a.last4 === last4);
  if (!acc && wallet) acc = accounts.find((a) => [a.institution, a.name].some((n) => n && n.toUpperCase().replace(/\s/g, '').includes(wallet)));
  if (!acc && bank) acc = accounts.find((a) => (a.institution || '').toUpperCase().includes(bank) && (method !== 'credit' || a.type === 'credit'));
  if (!acc && method === 'cash') acc = accounts.find((a) => a.type === 'cash');
  return { method, hint, accountId: acc?.id || 'unknown' };
}

function findItems(lines, total) {
  const out = [];
  for (const raw of lines) {
    const l = fixDigits(raw);
    if (SKIP_ITEM.test(l)) continue;
    const price = amountOf(l);
    if (!price || (total && price > total * 1.01)) continue;
    const name = l.replace(AMOUNT, '').replace(/\s*\d+\s*[xX@]\s*[\d.,]+\s*$/, '').replace(/\s+\d{1,3}\s*$/, '').replace(/[|_]+/g, ' ').trim();
    if ((name.match(/[a-z]/gi) || []).length < 3) continue;
    const q = l.match(/\b(\d{1,3})\s*[xX@]/);
    out.push({ name: name.slice(0, 40), qty: q ? Number(q[1]) : 1, price });
    if (out.length >= 30) break;
  }
  return out;
}

export function parseReceiptText(text, state) {
  const lines = String(text || '').split('\n').map((l) => fixWords(l.replace(/\s+/g, ' ').trim())).filter((l) => l.length > 1);
  const accounts = state.accounts.filter((a) => !a.archived);
  const fuel = parseFuel(text);
  const found = findTotal(lines);
  const total = fuel?.checked ? fuel.total : found.total;
  const merchant = findMerchant(lines);
  const pay = findPayment(text, accounts);
  const cats = state.categories.filter((c) => c.type === 'expense').map((c) => c.id);
  const guess = ruleFor(state, merchant) || ruleFor(state, text) || guessCategory(merchant) || guessCategory(text) || 'belanja';
  return {
    is_receipt: total > 0,
    merchant,
    date: findDate(text) || todayStr(),
    total,
    currency: 'IDR',
    items: findItems(lines, total),
    category_id: cats.includes(guess) ? guess : cats.includes('lainnya') ? 'lainnya' : cats[0],
    payment_method: pay.method,
    card_hint: pay.hint,
    account_id: pay.accountId,
    note: merchant,
    raw: text,
    fuel,
    sure: !!(fuel?.checked || found.sure),
  };
}

// local threshold: each pixel against the average around it, so shadows and faded print come out black on white
async function binarize(src) {
  const dataUrl = await cropPaper(src, { width: 1500, maxSide: 5000, type: 'image/png' });
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = 1;
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h), px = d.data;
      const sum = new Float64Array((w + 1) * (h + 1)), gray = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        let row = 0;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4, v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          gray[y * w + x] = v; row += v;
          sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
        }
      }
      const r = Math.max(8, Math.round(w / 32));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r);
        const avg = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        const i = (y * w + x) * 4;
        px[i] = px[i + 1] = px[i + 2] = gray[y * w + x] < avg * 0.88 ? 0 : 255;
      }
      g.putImageData(d, 0, 0);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}

export async function ocrReceipt(state, dataUrl, onProgress) {
  const w = await worker(onProgress);
  const first = (await w.recognize(await prepare(dataUrl))).data.text;
  const a = parseReceiptText(first, state);
  if (a.sure && (!a.fuel || a.fuel.checked)) return a;
  // unsure: read a cleaned-up black-and-white copy too, then let both texts complete each other
  const second = (await w.recognize(await binarize(dataUrl))).data.text;
  const b = parseReceiptText(second, state);
  if (b.fuel?.checked) return b;
  const both = parseReceiptText(first + '\n' + second, state);
  const fuel = a.fuel || b.fuel || both.fuel;
  // the reading whose total is confirmed by the rest of the receipt wins; otherwise the one with more found
  const filled = (r) => (r.sure ? 10 : 0) + (r.total ? 3 : 0) + (r.merchant ? 1 : 0) + (r.items.length ? 1 : 0) + (r.date !== todayStr() ? 1 : 0) + (r.account_id !== 'unknown' ? 1 : 0);
  const best = [a, b, both].sort((x, y) => filled(y) - filled(x))[0];
  const out = {
    ...best,
    merchant: best.merchant || a.merchant || b.merchant,
    date: best.date !== todayStr() ? best.date : a.date !== todayStr() ? a.date : b.date,
    items: best.items.length ? best.items : a.items.length >= b.items.length ? a.items : b.items,
    account_id: best.account_id !== 'unknown' ? best.account_id : a.account_id !== 'unknown' ? a.account_id : b.account_id,
    card_hint: best.card_hint || a.card_hint || b.card_hint,
  };
  if (fuel) return { ...out, fuel, total: fuel.checked ? fuel.total : out.total || fuel.total };
  return out;
}

// plain text of any image (used for account statement screenshots)
export async function ocrText(dataUrl, onProgress) {
  const w = await worker(onProgress);
  const img = await prepare(dataUrl, false);
  const { data } = await w.recognize(img);
  return data.text;
}
