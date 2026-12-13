// Account statement (mutasi rekening) screenshots → a list of transactions.
// Works on text from on-device OCR or Google OCR; the AI engine returns the same shape directly.
// Handles the usual Indonesian layouts: BCA ("05/12 ... 150.000,00 DB 2.345.678,90"), Livin/BRImo/BNI
// ("-Rp50.000" / "+Rp1.000.000" with date headers like "05 Des 2026" or "Hari ini"), e-wallet histories.
import { parseAmount, todayStr, guessCategory } from './lib.js';
import { ruleFor } from './manage.jsx';

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

// a date on its own or at the start of a line; returns [isoDate, matchedText]
export function findDate(line, now = new Date()) {
  const y0 = now.getFullYear();
  const fix = (y, m, d) => {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    let yy = y ? (y < 100 ? 2000 + y : y) : y0;
    let iso = `${yy}-${pad(m)}-${pad(d)}`;
    if (!y && iso > todayStr()) iso = `${yy - 1}-${pad(m)}-${pad(d)}`; // "05/12" seen in January means last December
    return iso;
  };
  let m;
  if (/\b(hari ini|today)\b/i.test(line)) return [todayStr(), line.match(/\b(hari ini|today)\b/i)[0]];
  if (/\b(kemarin|yesterday)\b/i.test(line)) { const d = new Date(now.getTime() - 864e5); return [`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, line.match(/\b(kemarin|yesterday)\b/i)[0]]; }
  if ((m = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) return [fix(+m[1], +m[2], +m[3]), m[0]];
  if ((m = line.match(/\b(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?\b(?![.,]\d{3})/))) {
    const iso = fix(m[3] ? +m[3] : 0, +m[2], +m[1]);
    if (iso) return [iso, m[0]];
  }
  if ((m = line.match(/\b(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(20\d{2}|\d{2}))?\b/i)) && MON[m[2].toLowerCase()]) return [fix(m[3] ? +m[3] : 0, MON[m[2].toLowerCase()], +m[1]), m[0]];
  return null;
}

const AMOUNT = /([+\-−–])?\s*(?:rp\.?|idr)?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,}(?:[.,]\d{1,2})?|\d{1,3}[.,]\d{2}(?!\d))/gi;
const OUT = /\b(db|debit|debet|keluar|pembayaran|bayar|transfer ke|trsf.*\bdb\b|tarik|tarikan|pembelian|biaya|qris|top ?up|kirim)\b/i;
const IN = /\b(cr|kredit|credit|masuk|diterima|terima|transfer dari|gaji|refund|cashback|bunga|setoran|penerimaan)\b/i;
const NOISE = /^(saldo|balance|total|limit|mutasi|rekening|riwayat|transaksi|history|filter|unduh|download|periode|semua|pemasukan|pengeluaran|halaman|page)\b/i;
const BALANCE = /\b(saldo|balance|sisa)\b/i;

function cleanDesc(s) {
  return s
    .replace(AMOUNT, ' ')
    .replace(/\b(db|cr|idr|rp|debit|debet|kredit|credit)\b\.?/gi, ' ')
    .replace(/\S*\/\S*/g, ' ') // reference codes such as 0112/FTSCY/WS95051
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/[|•·*_=<>]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

export function parseStatementText(text, state) {
  const lines = String(text || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = [];
  let curDate = null, pending = [], lastMarked = false;
  for (let raw of lines) {
    let line = raw;
    const d = findDate(line);
    if (d && d[0]) {
      curDate = d[0];
      line = line.replace(d[1], ' ').trim();
      if (!line) continue;
    }
    const amounts = [...line.matchAll(AMOUNT)].map((m) => ({ sign: m[1] || '', raw: m[2], value: parseAmount(m[2]), at: m.index, text: m[0] }))
      // bare digit runs are reference numbers unless they carry a separator, a sign or "Rp"
      .filter((a) => a.value >= 100 && (/[.,]/.test(a.raw) || a.sign || /rp|idr/i.test(a.text)));
    if (!amounts.length) {
      if ((line.match(/[a-z]/gi) || []).length < 3 || NOISE.test(line)) continue;
      // BCA prints the counterparty on the line under the row: it belongs to the row above
      if (lastMarked && out.length && !d) { const prev = out[out.length - 1]; prev.description = cleanDesc(prev.description + ' ' + line); continue; }
      pending = [...pending, line].slice(-2);
      continue;
    }
    // a balance line ("Saldo 2.345.678") is not a transaction unless it also carries a debit/credit marker
    const marked = /\b(db|cr)\b/i.test(line);
    if (BALANCE.test(line) && !marked && !amounts.some((a) => a.sign)) { pending = []; continue; }
    // BCA puts the amount first and the running balance last: take the amount followed by DB/CR, else the first one
    let pick = amounts[0];
    const dbcr = line.match(/(\d[\d.,]*)\s*(db|cr)\b/i);
    if (dbcr) pick = amounts.find((a) => a.text.includes(dbcr[1])) || pick;
    const signed = amounts.find((a) => a.sign);
    if (signed) pick = signed;
    let type = 'expense';
    if (pick.sign === '+') type = 'income';
    else if (pick.sign) type = 'expense';
    else if (/\bcr\b/i.test(line)) type = 'income';
    else if (/\bdb\b/i.test(line)) type = 'expense';
    else if (IN.test(line + ' ' + pending.join(' ')) && !OUT.test(line)) type = 'income';
    let desc = cleanDesc(line);
    const last = pending[pending.length - 1] || '';
    const fromPending = last.length < 8 ? pending.join(' ') : last;
    if ((desc.match(/[a-z]/gi) || []).length < 3) desc = cleanDesc(fromPending);
    else if (pending.length && desc.length < 12) desc = cleanDesc(pending[pending.length - 1] + ' ' + desc);
    pending = [];
    lastMarked = marked;
    out.push({ date: curDate || todayStr(), description: desc || 'Transaksi', amount: Math.round(pick.value), type });
  }
  // OCR sometimes reads one row twice
  const seen = new Set();
  const items = out.filter((x) => { const k = x.date + x.amount + x.type + x.description; if (seen.has(k)) return false; seen.add(k); return true; });
  return { items: items.map((x) => withCategory(x, state)), bank_hint: bankHint(text) };
}

export function withCategory(x, state) {
  const cats = state.categories.filter((c) => c.type === x.type).map((c) => c.id);
  const g = ruleFor(state, x.description) || guessCategory(x.description);
  const category_id = x.category_id && cats.includes(x.category_id) ? x.category_id : g && cats.includes(g) ? g : x.type === 'income' ? (/gaji|salary|payroll/i.test(x.description) && cats.includes('gaji') ? 'gaji' : cats.includes('lainnya-in') ? 'lainnya-in' : cats[0]) : cats.includes('lainnya') ? 'lainnya' : cats[0];
  return { ...x, category_id };
}

const BANKS = ['BCA', 'MANDIRI', 'LIVIN', 'BNI', 'BRI', 'BRIMO', 'CIMB', 'OCTO', 'PERMATA', 'DANAMON', 'OCBC', 'BSI', 'JAGO', 'SEABANK', 'JENIUS', 'BLU', 'GOPAY', 'OVO', 'DANA', 'SHOPEEPAY', 'DBS', 'UOB'];
export function bankHint(text) {
  // only the app header at the top names the bank; rows like "Transfer ke GOPAY" name the other side
  const t = String(text || '').split('\n').filter((l) => l.trim()).slice(0, 3).join(' ').toUpperCase();
  const b = BANKS.find((x) => new RegExp('\\b' + x + '\\b').test(t));
  return b === 'LIVIN' ? 'MANDIRI' : b === 'BRIMO' ? 'BRI' : b === 'OCTO' ? 'CIMB' : b || '';
}

// which of the user's accounts this statement belongs to
export function guessAccount(state, hint, aiId) {
  const accs = state.accounts.filter((a) => !a.archived);
  if (aiId && accs.some((a) => a.id === aiId)) return aiId;
  if (hint) {
    const h = hint.toUpperCase().replace(/\s/g, '');
    const hit = accs.find((a) => [a.institution, a.name].some((n) => n && n.toUpperCase().replace(/\s/g, '').includes(h)));
    if (hit) return hit.id;
  }
  return localStorage.getItem('celengan.lastAcc') || accs[0]?.id;
}

// already recorded? same account, same amount and type, date within a day
export function isDuplicate(state, accountId, x) {
  const t0 = new Date(x.date).getTime();
  return state.txns.some((t) => t.accountId === accountId && t.type === x.type && Math.round(t.amount) === x.amount && Math.abs(new Date(t.date).getTime() - t0) <= 864e5);
}
