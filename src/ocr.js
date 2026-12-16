// Free, on-device receipt reading ("Standar"): Tesseract OCR in the browser + rules for Indonesian receipts.
// Nothing leaves the phone except the one-time download of the OCR engine and language data.
import { parseAmount, guessCategory, todayStr } from './lib.js';
import { ruleFor } from './manage.jsx';
import { parseFuel } from './fuel.js';

let workerP = null, report = null;
export const warm = () => worker().catch(() => {});
async function worker(onProgress) {
  report = onProgress;
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import('tesseract.js');
      return createWorker(['ind', 'eng'], 1, {
        logger: (m) => report?.(m),
      });
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

// grey, contrast-stretched copy: OCR reads thermal receipts much better
function prepare(dataUrl) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      let lo = 255, hi = 0;
      for (let i = 0; i < px.length; i += 4) {
        const v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        px[i] = v;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      const span = Math.max(1, hi - lo);
      for (let i = 0; i < px.length; i += 4) {
        const v = Math.min(255, Math.max(0, ((px[i] - lo) / span) * 255 * 1.15 - 20));
        px[i] = px[i + 1] = px[i + 2] = v;
      }
      g.putImageData(d, 0, 0);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}

// ---------- receipt text → fields ----------
const AMOUNT = /(?:rp\.?\s*)?(-?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|-?\d{3,9}(?:[.,]\d{1,2})?)\s*$/i;
const SKIP_ITEM = /(service|\bsvc\b|pb\s*1\b|sub\s*total|total|tunai|cash|kembali|change|ppn|pajak|tax|diskon|disc|hemat|potongan|bayar|debit|kredit|credit|qris|gopay|ovo|dana|shopeepay|kartu|card|saldo|point|poin|member|npwp|telp|tel\.|kasir|struk|no\.|terima kasih|thank)/i;
const MONTHS_ID = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };

const amountOf = (line) => {
  const m = line.match(AMOUNT);
  if (!m) return 0;
  const v = parseAmount(m[1].replace(/^-/, ''));
  return v >= 100 ? v : 0; // ignore tiny numbers (qty, codes)
};

function findTotal(lines) {
  const strong = /(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|total\s*harga|amount\s*due|net\s*total)/i;
  const weak = /\b(total|jumlah|tagihan|amount)\b/i;
  const bad = /(sub\s*total|total\s*item|total\s*qty|total\s*disc|total\s*hemat|total\s*diskon|item\(s\))/i;
  for (const re of [strong, weak]) {
    const hits = lines.map((l, i) => ({ l, i })).filter(({ l }) => re.test(l) && !bad.test(l));
    for (const { l, i } of hits.reverse()) {
      const v = amountOf(l) || amountOf(lines[i + 1] || '');
      if (v) return v;
    }
  }
  // fallback: the largest amount that is not cash handed over or change
  const vals = lines.filter((l) => !/(tunai|cash|kembali|change|bayar)/i.test(l)).map(amountOf).filter(Boolean);
  return vals.length ? Math.max(...vals) : 0;
}

function findDate(text) {
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    const mo = Number(m[2]), d = Number(m[1]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  m = text.match(/\b(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(20\d{2})\b/i);
  if (m && MONTHS_ID[m[2].toLowerCase()]) return `${m[3]}-${String(MONTHS_ID[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

function findMerchant(lines) {
  for (const l of lines.slice(0, 6)) {
    const letters = (l.match(/[a-z]/gi) || []).length;
    if (letters >= 3 && letters / l.length > 0.5 && !/(struk|receipt|invoice|nota|selamat|welcome|jl\.|jalan|telp|npwp)/i.test(l)) {
      return l.replace(/\s{2,}/g, ' ').trim().slice(0, 40);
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
  for (const l of lines) {
    if (SKIP_ITEM.test(l)) continue;
    const price = amountOf(l);
    if (!price || price > total * 1.01) continue;
    const name = l.replace(AMOUNT, '').replace(/\s*\d+\s*[xX@]\s*[\d.,]+\s*$/, '').replace(/[|_]+/g, ' ').trim();
    if ((name.match(/[a-z]/gi) || []).length < 3) continue;
    const q = l.match(/\b(\d{1,3})\s*[xX@]/);
    out.push({ name: name.slice(0, 40), qty: q ? Number(q[1]) : 1, price });
    if (out.length >= 30) break;
  }
  return out;
}

export function parseReceiptText(text, state) {
  const lines = String(text || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 1);
  const accounts = state.accounts.filter((a) => !a.archived);
  const fuel = parseFuel(text);
  const total = fuel?.checked ? fuel.total : findTotal(lines);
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
  };
}

// local threshold: each pixel against the average around it, so shadows and faded print come out black on white
function binarize(dataUrl) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(2, 2200 / Math.max(img.width, img.height));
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
  if (a.total && (!a.fuel || a.fuel.checked)) return a;
  // unsure: read a cleaned-up copy too and let both texts complete each other
  const second = (await w.recognize(await binarize(dataUrl))).data.text;
  const b = parseReceiptText(second, state);
  if (b.fuel?.checked) return b;
  const fuel = parseFuel(first + '\n' + second);
  if (fuel) return { ...(a.total ? a : b), fuel, total: fuel.checked ? fuel.total : a.total || b.total || fuel.total };
  return a.total ? a : b;
}

// plain text of any image (used for account statement screenshots)
export async function ocrText(dataUrl, onProgress) {
  const w = await worker(onProgress);
  const img = await prepare(dataUrl);
  const { data } = await w.recognize(img);
  return data.text;
}
